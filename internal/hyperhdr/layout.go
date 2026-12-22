package hyperhdr

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"os"
	"reflect"
	"time"
)

const (
	applyTimeout = 20 * time.Second
	maxLEDs      = 5000
	ledsKey      = "leds"
	// Smaller differences are rounding and invisible in the picture.
	sameValue = 1e-6
	// HyperHDR updates this section on its own while it calibrates and ignores it when saving.
	selfUpdatingKey = "videoDetection"
)

var (
	// ErrRejected means that HyperHDR refused to save. Nothing has changed.
	ErrRejected = errors.New("HyperHDR refused to save")
	// ErrUnconfirmed means that a layout was sent, but reading it back failed or showed something else.
	ErrUnconfirmed = errors.New("the result could not be confirmed")
	// ErrInvalidLayout means that HyperHDR would replace values of this layout by its defaults.
	ErrInvalidLayout = errors.New("invalid layout")
)

// LED is one entry of a layout. HyperHDR rejects unknown fields.
type LED struct {
	HMin     float64 `json:"hmin"`
	HMax     float64 `json:"hmax"`
	VMin     float64 `json:"vmin"`
	VMax     float64 `json:"vmax"`
	Group    int     `json:"group"`
	Disabled bool    `json:"disabled,omitempty"`
}

// Status is what HyperHDR tells without a login.
type Status struct {
	LEDs json.RawMessage `json:"leds"`
	// LoggedIn says whether the studio has a token. HyperHDR may still reject it.
	LoggedIn bool `json:"loggedIn"`
}

// Status reads the running layout.
func (c *Client) Status(ctx context.Context) (Status, error) {
	ctx, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()
	body := bytes.NewBufferString(`{"command":"serverinfo"}`)
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.rpcURL, body)
	if err != nil {
		return Status{}, err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return Status{}, unreachable(err)
	}
	defer func() { _ = response.Body.Close() }()
	var answer struct {
		Success bool   `json:"success"`
		Error   string `json:"error"`
		Info    Status `json:"info"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxMessage)).Decode(&answer); err != nil {
		return Status{}, unreachable(err)
	}
	if !answer.Success || len(answer.Info.LEDs) == 0 {
		return Status{}, fmt.Errorf("%w: serverinfo failed: %s", ErrUnreachable, answer.Error)
	}
	_, err = os.Stat(c.tokenPath)
	return Status{LEDs: answer.Info.LEDs, LoggedIn: err == nil}, nil
}

// EncodeLayout checks a layout as strictly as HyperHDR's schema does. HyperHDR itself would not report
// a violation, but silently write defaults instead.
func EncodeLayout(leds []LED) (json.RawMessage, error) {
	if len(leds) == 0 || len(leds) > maxLEDs {
		return nil, fmt.Errorf("%w: between 1 and %d LEDs are allowed", ErrInvalidLayout, maxLEDs)
	}
	for i, led := range leds {
		if led.HMin < 0 || led.HMin >= led.HMax || led.HMax > 1 || led.VMin < 0 || led.VMin >= led.VMax || led.VMax > 1 || led.Group != 0 {
			return nil, fmt.Errorf("%w: LED %d", ErrInvalidLayout, i)
		}
	}
	return json.Marshal(leds)
}

// SameLayout says whether a running layout reads the picture like the given LEDs.
func SameLayout(running json.RawMessage, leds []LED) bool {
	var current []LED
	if json.Unmarshal(running, &current) != nil || len(current) != len(leds) {
		return false
	}
	near := func(a, b float64) bool { return math.Abs(a-b) <= sameValue }
	for i, led := range leds {
		other := current[i]
		if led.Disabled != other.Disabled || !near(led.HMin, other.HMin) || !near(led.HMax, other.HMax) ||
			!near(led.VMin, other.VMin) || !near(led.VMax, other.VMax) {
			return false
		}
	}
	return true
}

// Apply replaces the running layout. backup receives the configuration from before; if it fails, nothing is sent.
func (c *Client) Apply(ctx context.Context, leds json.RawMessage, backup func(config map[string]json.RawMessage) error) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	// Once started, the change is finished even if the browser goes away.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), applyTimeout)
	defer cancel()
	c.close()
	if err := c.connect(ctx); err != nil {
		return err
	}
	defer c.close()

	before, err := c.config(ctx)
	if err != nil {
		return err
	}
	if err := backup(before); err != nil {
		return fmt.Errorf("back up the running layout: %w", err)
	}
	// HyperHDR fills missing sections with defaults, so the message has to contain all of them. It only
	// reloads the sections that differ.
	next := make(map[string]json.RawMessage, len(before))
	for key, section := range before {
		next[key] = section
	}
	next[ledsKey] = leds
	answer, err := c.call(ctx, map[string]any{"command": "config", "subcommand": "setconfig", "config": next})
	if err != nil {
		return fmt.Errorf("%w: %w", ErrUnconfirmed, err)
	}
	if !answer.Success {
		return fmt.Errorf("%w: %s", ErrRejected, answer.Error)
	}
	after, err := c.config(ctx)
	if err != nil {
		return fmt.Errorf("%w: %w", ErrUnconfirmed, err)
	}
	return compare(next, after)
}

func (c *Client) config(ctx context.Context) (map[string]json.RawMessage, error) {
	answer, err := c.call(ctx, map[string]any{"command": "config", "subcommand": "getconfig"})
	if err != nil {
		return nil, err
	}
	if !answer.Success {
		return nil, fmt.Errorf("%w: %s", ErrLogin, answer.Error)
	}
	var config map[string]json.RawMessage
	if err := json.Unmarshal(answer.Info, &config); err != nil {
		return nil, fmt.Errorf("decode HyperHDR configuration: %w", err)
	}
	if len(config[ledsKey]) == 0 {
		return nil, errors.New("the HyperHDR configuration contains no layout")
	}
	return config, nil
}

func compare(want, got map[string]json.RawMessage) error {
	for key := range want {
		if key == selfUpdatingKey {
			continue
		}
		var a, b any
		if json.Unmarshal(want[key], &a) != nil || json.Unmarshal(got[key], &b) != nil || !reflect.DeepEqual(a, b) {
			return fmt.Errorf("%w: section %q differs", ErrUnconfirmed, key)
		}
	}
	return nil
}
