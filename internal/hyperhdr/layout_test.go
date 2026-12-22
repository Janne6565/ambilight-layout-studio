package hyperhdr

import (
	"encoding/json"
	"errors"
	"testing"
)

var next = json.RawMessage(`[{"hmin":0.1,"hmax":0.2,"vmin":0.9,"vmax":1,"group":0}]`)

func ignore(map[string]json.RawMessage) error { return nil }

func TestStatusNeedsNoLogin(t *testing.T) {
	fake, client := start(t)
	status, err := client.Status(t.Context())
	if err != nil || status.LoggedIn || string(status.LEDs) != string(fake.config["leds"]) {
		t.Fatalf("got %s %v %v", status.LEDs, status.LoggedIn, err)
	}
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	if status, _ := client.Status(t.Context()); !status.LoggedIn {
		t.Fatal("the login is not reported")
	}
}

func TestApplyBacksUpAndChangesOnlyTheLayout(t *testing.T) {
	fake, client := start(t)
	if err := client.Apply(t.Context(), next, ignore); !errors.Is(err, ErrLogin) {
		t.Fatalf("expected ErrLogin, got %v", err)
	}
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	old := string(fake.config["leds"])
	var saved map[string]json.RawMessage
	err := client.Apply(t.Context(), next, func(config map[string]json.RawMessage) error {
		if string(fake.config["leds"]) != old {
			t.Error("changed before the backup")
		}
		saved = config
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if string(saved["leds"]) != old || len(saved) != 3 {
		t.Fatalf("incomplete backup: %v", saved)
	}
	if string(fake.config["leds"]) != string(next) || string(fake.config["device"]) != `{"type":"wled","brightness":1.0}` {
		t.Fatalf("unexpected configuration: %s", fake.config)
	}
}

func TestApplyWithoutBackupSendsNothing(t *testing.T) {
	fake, client := start(t)
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	old, full := string(fake.config["leds"]), errors.New("disk full")
	if err := client.Apply(t.Context(), next, func(map[string]json.RawMessage) error { return full }); !errors.Is(err, full) {
		t.Fatalf("got %v", err)
	}
	fake.refuse.Store(true)
	if err := client.Apply(t.Context(), next, ignore); !errors.Is(err, ErrRejected) {
		t.Fatalf("expected ErrRejected, got %v", err)
	}
	if string(fake.config["leds"]) != old {
		t.Fatal("the layout changed")
	}
	fake.refuse.Store(false)
	fake.resets.Store(true)
	if err := client.Apply(t.Context(), next, ignore); !errors.Is(err, ErrUnconfirmed) {
		t.Fatalf("expected ErrUnconfirmed, got %v", err)
	}
}

func TestEncodeLayoutRejectsWhatHyperHDRWouldReplace(t *testing.T) {
	good := LED{HMin: 0.1, HMax: 0.2, VMin: 0, VMax: 1, Disabled: true}
	if data, err := EncodeLayout([]LED{good}); err != nil || string(data) != `[{"hmin":0.1,"hmax":0.2,"vmin":0,"vmax":1,"group":0,"disabled":true}]` {
		t.Fatalf("%s %v", data, err)
	}
	for _, leds := range [][]LED{nil, {{HMin: -0.1, HMax: 1, VMax: 1}}, {{HMax: 1.1, VMax: 1}}, {{HMin: 0.5, HMax: 0.5, VMax: 1}}, {good, {}}} {
		if _, err := EncodeLayout(leds); !errors.Is(err, ErrInvalidLayout) {
			t.Fatalf("%v: %v", leds, err)
		}
	}
}
