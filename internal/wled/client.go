// Package wled reads and changes the LED outputs of a WLED controller. Nothing else on it is ever changed.
package wled

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"reflect"
	"slices"
	"strings"
	"sync"
	"time"
)

const (
	callTimeout  = 5 * time.Second
	applyTimeout = 20 * time.Second
	// WLED applies outputs in its main loop, after it has answered.
	settleTime = 10 * time.Second
	settlePoll = 400 * time.Millisecond
	maxBody    = 1 << 20

	maxOutputs = 16
	maxLEDs    = 5000
	maxGPIO    = 48
	// WLED's range of LED types with a single data wire.
	minDigital = 16
	maxDigital = 39
)

var (
	// ErrNotConfigured means that no address is set.
	ErrNotConfigured = errors.New("WLED address not configured")
	// ErrUnreachable means that WLED does not answer.
	ErrUnreachable = errors.New("WLED unreachable")
	// ErrLocked means that WLED asks for its settings PIN.
	ErrLocked = errors.New("WLED is locked with a PIN")
	// ErrUnsupported means that WLED has outputs the studio cannot describe.
	ErrUnsupported = errors.New("unsupported WLED outputs")
	// ErrInvalidOutputs means that the requested outputs make no sense.
	ErrInvalidOutputs = errors.New("invalid outputs")
	// ErrRejected means that WLED refused the change. Nothing has changed.
	ErrRejected = errors.New("WLED refused the change")
	// ErrUnconfirmed means that a change was sent, but WLED does not report it back.
	ErrUnconfirmed = errors.New("the result could not be confirmed")
)

// Output is one data pin and the LEDs behind it.
type Output struct {
	GPIO     int  `json:"gpio"`
	Count    int  `json:"count"`
	Reversed bool `json:"reversed"`
}

// Status is what WLED is set to.
type Status struct {
	Outputs []Output `json:"outputs"`
	// Total counts all LEDs, also on outputs that the studio cannot describe.
	Total int `json:"total"`
	// Supported is false if the studio must not change these outputs.
	Supported bool `json:"supported"`
}

// Config is WLED's configuration by section, without passwords, which WLED never reports.
type Config map[string]json.RawMessage

type object = map[string]json.RawMessage

// Client talks to one WLED.
type Client struct {
	base *url.URL
	http *http.Client
	poll time.Duration
	wait time.Duration
	mu   sync.Mutex
}

// New creates a client. Without an address every call fails with ErrNotConfigured.
func New(base *url.URL) *Client {
	return &Client{base: base, http: &http.Client{Timeout: callTimeout}, poll: settlePoll, wait: settleTime}
}

// Status reads the outputs.
func (c *Client) Status(ctx context.Context) (Status, error) {
	config, err := c.config(ctx)
	if err != nil {
		return Status{}, err
	}
	return Describe(config)
}

// Describe extracts the outputs from a configuration.
func Describe(config Config) (Status, error) {
	_, entries, err := ledSection(config)
	if err != nil {
		return Status{}, err
	}
	status := Status{Outputs: []Output{}, Supported: len(entries) > 0}
	for _, entry := range entries {
		var bus struct {
			Start int   `json:"start"`
			Len   int   `json:"len"`
			Pin   []int `json:"pin"`
			Type  int   `json:"type"`
			Rev   bool  `json:"rev"`
		}
		if err := decode(entry, &bus); err != nil {
			return Status{}, err
		}
		if len(bus.Pin) != 1 || bus.Type < minDigital || bus.Type > maxDigital || bus.Start != status.Total {
			status.Supported = false
		}
		output := Output{Count: bus.Len, Reversed: bus.Rev}
		if len(bus.Pin) > 0 {
			output.GPIO = bus.Pin[0]
		}
		status.Outputs = append(status.Outputs, output)
		status.Total = max(status.Total, bus.Start+bus.Len)
	}
	return status, nil
}

// Validate checks requested outputs.
func Validate(outputs []Output) error {
	if len(outputs) == 0 || len(outputs) > maxOutputs {
		return fmt.Errorf("%w: between 1 and %d outputs are allowed", ErrInvalidOutputs, maxOutputs)
	}
	total := 0
	used := map[int]bool{}
	for _, output := range outputs {
		if output.GPIO < 0 || output.GPIO > maxGPIO || used[output.GPIO] {
			return fmt.Errorf("%w: GPIO %d", ErrInvalidOutputs, output.GPIO)
		}
		if output.Count < 1 || output.Count > maxLEDs {
			return fmt.Errorf("%w: %d LEDs", ErrInvalidOutputs, output.Count)
		}
		used[output.GPIO] = true
		total += output.Count
	}
	if total > maxLEDs {
		return fmt.Errorf("%w: %d LEDs", ErrInvalidOutputs, total)
	}
	return nil
}

// Apply changes the outputs. backup receives the configuration from before; if it fails, nothing is sent.
func (c *Client) Apply(ctx context.Context, outputs []Output, backup func(Config) error) error {
	if err := Validate(outputs); err != nil {
		return err
	}
	return c.change(ctx, backup, func(before Config) ([]object, error) {
		status, err := Describe(before)
		if err != nil {
			return nil, err
		}
		if !status.Supported {
			return nil, ErrUnsupported
		}
		_, entries, err := ledSection(before)
		if err != nil {
			return nil, err
		}
		return build(entries, status.Outputs, outputs)
	})
}

// Restore puts back the outputs of an earlier configuration, including their colour order and LED type.
func (c *Client) Restore(ctx context.Context, saved Config, backup func(Config) error) error {
	return c.change(ctx, backup, func(Config) ([]object, error) {
		_, entries, err := ledSection(saved)
		if err == nil && len(entries) == 0 {
			err = errors.New("the backup contains no outputs")
		}
		return entries, err
	})
}

func (c *Client) change(ctx context.Context, backup func(Config) error, plan func(before Config) ([]object, error)) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	// Once started, the change is finished even if the browser goes away.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), applyTimeout)
	defer cancel()
	before, err := c.config(ctx)
	if err != nil {
		return err
	}
	entries, err := plan(before)
	if err != nil {
		return err
	}
	body, err := patch(before, entries)
	if err != nil {
		return err
	}
	if err := backup(before); err != nil {
		return fmt.Errorf("back up the WLED configuration: %w", err)
	}
	if err := c.post(ctx, body); err != nil {
		return err
	}
	return c.confirm(ctx, before, entries)
}

// build describes the wanted outputs in WLED's terms. An output keeps the settings of its pin, such as the
// colour order. A new pin gets those of the output it replaces, or else of the first one.
func build(entries []object, current, wanted []Output) ([]object, error) {
	result := make([]object, 0, len(wanted))
	start := 0
	for i, output := range wanted {
		template := slices.IndexFunc(current, func(o Output) bool { return o.GPIO == output.GPIO })
		if template < 0 && i < len(entries) {
			template = i
		}
		entry := object{}
		for key, value := range entries[max(template, 0)] {
			entry[key] = value
		}
		for key, value := range map[string]any{"start": start, "len": output.Count, "pin": []int{output.GPIO}, "rev": output.Reversed} {
			data, err := json.Marshal(value)
			if err != nil {
				return nil, err
			}
			entry[key] = data
		}
		result = append(result, entry)
		start += output.Count
	}
	return result, nil
}

// patch creates the smallest message that changes only the outputs. WLED keeps most values that are missing
// from a message, but resets three groups of them, which therefore have to come along: everything next to the
// outputs in hw.led, the gamma correction and the paired remotes.
func patch(before Config, entries []object) ([]byte, error) {
	led, _, err := ledSection(before)
	if err != nil {
		return nil, err
	}
	total := 0
	for _, entry := range entries {
		var length int
		if err := json.Unmarshal(entry["len"], &length); err != nil {
			return nil, fmt.Errorf("read output length: %w", err)
		}
		total += length
	}
	next := map[string]any{}
	for key, value := range led {
		next[key] = value
	}
	next["ins"], next["total"] = entries, total
	message := map[string]any{"hw": map[string]any{"led": next}}

	for _, keep := range []struct{ section, key string }{{"light", "gc"}, {"nw", "linked_remote"}} {
		var section object
		if data, ok := before[keep.section]; ok {
			if err := json.Unmarshal(data, &section); err != nil {
				return nil, fmt.Errorf("read WLED section %q: %w", keep.section, err)
			}
		}
		if value, ok := section[keep.key]; ok {
			message[keep.section] = object{keep.key: value}
		}
	}
	return json.Marshal(message)
}

func (c *Client) confirm(ctx context.Context, before Config, entries []object) error {
	deadline := time.Now().Add(c.wait)
	var last error
	for time.Now().Before(deadline) {
		select {
		case <-ctx.Done():
			return fmt.Errorf("%w: %w", ErrUnconfirmed, ctx.Err())
		case <-time.After(c.poll):
		}
		after, err := c.config(ctx)
		if err != nil {
			last = err
			continue
		}
		if last = compare(before, after, entries); last == nil {
			return nil
		}
	}
	return fmt.Errorf("%w: %w", ErrUnconfirmed, last)
}

// compare expects the new outputs and otherwise the old configuration.
func compare(before, after Config, entries []object) error {
	want, err := normalize(before)
	if err != nil {
		return err
	}
	got, err := normalize(after)
	if err != nil {
		return err
	}
	_, running, err := ledSection(after)
	if err != nil {
		return err
	}
	if len(running) != len(entries) {
		return fmt.Errorf("WLED reports %d outputs instead of %d", len(running), len(entries))
	}
	for i, entry := range entries {
		for _, key := range []string{"start", "len", "pin", "rev", "type", "order"} {
			if !same(entry[key], running[i][key]) {
				return fmt.Errorf("output %d: %q is %s instead of %s", i+1, key, running[i][key], entry[key])
			}
		}
	}
	for section := range want {
		if !reflect.DeepEqual(want[section], got[section]) {
			return fmt.Errorf("section %q changed", section)
		}
	}
	return nil
}

// normalize decodes a configuration and leaves out what a change of the outputs is allowed to touch.
func normalize(config Config) (map[string]any, error) {
	result := map[string]any{}
	for section, data := range config {
		var value any
		if err := json.Unmarshal(data, &value); err != nil {
			return nil, fmt.Errorf("read WLED section %q: %w", section, err)
		}
		result[section] = value
	}
	if hw, ok := result["hw"].(map[string]any); ok {
		if led, ok := hw["led"].(map[string]any); ok {
			delete(led, "ins")
			delete(led, "total")
		}
	}
	return result, nil
}

func same(a, b json.RawMessage) bool {
	var x, y any
	return json.Unmarshal(a, &x) == nil && json.Unmarshal(b, &y) == nil && reflect.DeepEqual(x, y)
}

func ledSection(config Config) (led object, entries []object, err error) {
	var hw object
	if err := json.Unmarshal(config["hw"], &hw); err != nil {
		return nil, nil, fmt.Errorf("read WLED hardware settings: %w", err)
	}
	if err := json.Unmarshal(hw["led"], &led); err != nil {
		return nil, nil, fmt.Errorf("read WLED LED settings: %w", err)
	}
	if err := json.Unmarshal(led["ins"], &entries); err != nil {
		return nil, nil, fmt.Errorf("read WLED outputs: %w", err)
	}
	return led, entries, nil
}

func decode(entry object, target any) error {
	data, err := json.Marshal(entry)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, target); err != nil {
		return fmt.Errorf("read WLED output: %w", err)
	}
	return nil
}

func (c *Client) config(ctx context.Context) (Config, error) {
	body, err := c.request(ctx, http.MethodGet, nil)
	if err != nil {
		return nil, err
	}
	var config Config
	if err := json.Unmarshal(body, &config); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	return config, nil
}

func (c *Client) post(ctx context.Context, body []byte) error {
	answer, err := c.request(ctx, http.MethodPost, body)
	switch {
	case errors.Is(err, ErrUnreachable):
		// It may have arrived nevertheless.
		return fmt.Errorf("%w: %w", ErrUnconfirmed, err)
	case err != nil:
		return err
	case !strings.Contains(string(answer), "success"):
		return fmt.Errorf("%w: %s", ErrRejected, answer)
	}
	return nil
}

func (c *Client) request(ctx context.Context, method string, body []byte) ([]byte, error) {
	if c.base == nil {
		return nil, ErrNotConfigured
	}
	request, err := http.NewRequestWithContext(ctx, method, c.base.JoinPath("json", "cfg").String(), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := c.http.Do(request)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	defer func() { _ = response.Body.Close() }()
	data, err := io.ReadAll(io.LimitReader(response.Body, maxBody))
	switch {
	case err != nil:
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	case response.StatusCode == http.StatusUnauthorized:
		return nil, ErrLocked
	case response.StatusCode >= http.StatusInternalServerError:
		return nil, fmt.Errorf("%w: status %d", ErrUnreachable, response.StatusCode)
	case response.StatusCode != http.StatusOK:
		return nil, fmt.Errorf("%w: status %d", ErrRejected, response.StatusCode)
	}
	return data, nil
}
