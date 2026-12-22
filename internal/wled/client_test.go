package wled

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"sync"
	"testing"
	"time"
)

const factory = `{
	"nw": {"ins": [{"ssid": "home", "pskl": 7}], "linked_remote": ["a1b2c3"]},
	"hw": {"led": {"total": 142, "maxpwr": 10000, "fps": 42, "rgbwm": 255, "ins": [
		{"start": 0, "len": 95, "pin": [16], "order": 1, "rev": false, "skip": 0, "type": 22, "ledma": 45},
		{"start": 95, "len": 47, "pin": [17], "order": 2, "rev": true, "skip": 0, "type": 22, "ledma": 45}
	]}, "btn": {"max": 4}},
	"light": {"gc": {"bri": 1, "col": 2.8, "val": 2.8}, "aseg": false}
}`

// fakeWLED treats missing values like deserializeConfig in WLED 16 does.
type fakeWLED struct {
	mu     sync.Mutex
	config map[string]any
	posts  int
	delay  time.Duration
	status int
	// badPin is refused silently, like a pin that is used for something else.
	badPin float64
}

func (f *fakeWLED) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.status != 0 {
		w.WriteHeader(f.status)
		return
	}
	if r.Method == http.MethodGet {
		_ = json.NewEncoder(w).Encode(f.config)
		return
	}
	f.posts++
	var message map[string]any
	if json.NewDecoder(r.Body).Decode(&message) != nil || r.Header.Get("Content-Type") != "application/json" {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	time.AfterFunc(f.delay, func() { f.apply(message) })
	_, _ = w.Write([]byte(`{"success":true}`))
}

func at(value any, path ...string) any {
	for _, key := range path {
		section, _ := value.(map[string]any)
		value = section[key]
	}
	return value
}

func (f *fakeWLED) apply(message map[string]any) {
	f.mu.Lock()
	defer f.mu.Unlock()
	led := at(f.config, "hw", "led").(map[string]any)
	for key, fallback := range map[string]any{"fps": 42.0, "rgbwm": 0.0} {
		led[key] = fallback
		if value := at(message, "hw", "led", key); value != nil {
			led[key] = value
		}
	}
	gamma := at(f.config, "light", "gc").(map[string]any)
	if value := at(message, "light", "gc", "bri"); value != nil {
		gamma["bri"] = value
	} else {
		gamma["bri"], gamma["col"] = 1.0, gamma["val"]
	}
	f.config["nw"].(map[string]any)["linked_remote"] = at(message, "nw", "linked_remote")
	entries, _ := at(message, "hw", "led", "ins").([]any)
	kept := []any{}
	for _, entry := range entries {
		if at(entry, "pin").([]any)[0] != f.badPin {
			kept = append(kept, entry)
		}
	}
	led["ins"], led["total"] = kept, at(message, "hw", "led", "total")
}

func start(t *testing.T) (*fakeWLED, *Client) {
	t.Helper()
	fake := &fakeWLED{delay: 20 * time.Millisecond, badPin: -1}
	if err := json.Unmarshal([]byte(factory), &fake.config); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(fake)
	t.Cleanup(server.Close)
	base, _ := url.Parse(server.URL)
	client := New(base)
	client.poll, client.wait = 5*time.Millisecond, 300*time.Millisecond
	return fake, client
}

func ignore(Config) error { return nil }

func TestStatus(t *testing.T) {
	_, client := start(t)
	status, err := client.Status(t.Context())
	want := Status{Outputs: []Output{{16, 95, false}, {17, 47, true}}, Total: 142, Supported: true}
	if err != nil || !reflect.DeepEqual(status, want) {
		t.Fatalf("got %+v, %v", status, err)
	}
}

func TestApplyChangesOnlyTheOutputsAndRestoreUndoesIt(t *testing.T) {
	fake, client := start(t)
	var original map[string]any
	_ = json.Unmarshal([]byte(factory), &original)
	var saved Config
	wanted := []Output{{17, 60, false}, {16, 40, true}, {18, 10, false}}
	err := client.Apply(t.Context(), wanted, func(config Config) error {
		if fake.posts != 0 {
			t.Error("changed before the backup")
		}
		saved = config
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	status, _ := client.Status(t.Context())
	if !reflect.DeepEqual(status, Status{Outputs: wanted, Total: 110, Supported: true}) {
		t.Fatalf("got %+v", status)
	}
	// Pin 17 keeps its own colour order although it moved.
	entries := at(fake.config, "hw", "led", "ins").([]any)
	if at(entries[0], "order") != 2.0 || at(entries[1], "order") != 1.0 || at(entries[2], "ledma") != 45.0 {
		t.Fatalf("settings mixed up: %v", entries)
	}
	if err := client.Restore(t.Context(), saved, ignore); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(fake.config, original) {
		t.Fatalf("not restored:\n%v\n%v", fake.config, original)
	}
}

func TestNothingIsSentWithoutBackupOrWithInvalidOutputs(t *testing.T) {
	fake, client := start(t)
	full := errors.New("disk full")
	if err := client.Apply(t.Context(), []Output{{16, 1, false}}, func(Config) error { return full }); !errors.Is(err, full) {
		t.Fatalf("got %v", err)
	}
	for _, outputs := range [][]Output{nil, {{16, 0, false}}, {{49, 1, false}}, {{16, 1, false}, {16, 1, false}}, {{16, 5000, false}, {17, 1, false}}} {
		if err := client.Apply(t.Context(), outputs, ignore); !errors.Is(err, ErrInvalidOutputs) {
			t.Errorf("%v: %v", outputs, err)
		}
	}
	// A network output is nothing the studio could describe.
	at(fake.config, "hw", "led", "ins").([]any)[1].(map[string]any)["type"] = 80.0
	if err := client.Apply(t.Context(), []Output{{16, 1, false}}, ignore); !errors.Is(err, ErrUnsupported) {
		t.Fatalf("got %v", err)
	}
	if fake.posts != 0 {
		t.Fatalf("%d changes sent", fake.posts)
	}
}

func TestProblemsAreReported(t *testing.T) {
	fake, client := start(t)
	fake.badPin = 26
	if err := client.Apply(t.Context(), []Output{{16, 95, false}, {26, 47, false}}, ignore); !errors.Is(err, ErrUnconfirmed) {
		t.Fatalf("expected ErrUnconfirmed, got %v", err)
	}
	fake.status = http.StatusUnauthorized
	if _, err := client.Status(t.Context()); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected ErrLocked, got %v", err)
	}
	fake.status = http.StatusServiceUnavailable
	if _, err := client.Status(t.Context()); !errors.Is(err, ErrUnreachable) {
		t.Fatalf("expected ErrUnreachable, got %v", err)
	}
	if _, err := New(nil).Status(t.Context()); !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("expected ErrNotConfigured, got %v", err)
	}
}
