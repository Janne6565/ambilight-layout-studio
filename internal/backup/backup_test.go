package backup

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"
)

func config(leds string) map[string]json.RawMessage {
	return map[string]json.RawMessage{"leds": json.RawMessage(leds), "device": json.RawMessage(`{"type":"wled"}`)}
}

func TestKeepsTheFirstAndTheNewest(t *testing.T) {
	store, err := Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	clock := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	store.now = func() time.Time { clock = clock.Add(time.Second); return clock }
	for i := range keep + 10 {
		if err := store.Save(fmt.Sprint(i), config(`[{"hmin":0.1}]`)); err != nil {
			t.Fatal(err)
		}
	}
	list, err := store.List()
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != keep || list[0].Name != fmt.Sprint(keep+9) || list[1].Name != fmt.Sprint(keep+8) || list[keep-1].Name != "0" {
		t.Fatalf("unexpected list: %d entries, %q ... %q", len(list), list[0].Name, list[len(list)-1].Name)
	}
	backup, err := store.Get(list[0].ID)
	if err != nil || string(backup.LEDs()) != `[{"hmin":0.1}]` || backup.Count != 1 {
		t.Fatalf("got %+v, %v", backup, err)
	}
	if info, _ := os.Stat(store.path(list[0].ID)); info.Mode().Perm() != 0o600 {
		t.Fatalf("backup has mode %v", info.Mode())
	}
}

func TestRejectsForeignIDsAndEmptyLayouts(t *testing.T) {
	store, err := Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"", "../workspace", "20260101T000000.000000"} {
		if _, err := store.Get(id); !errors.Is(err, ErrNotFound) {
			t.Fatalf("%q: %v", id, err)
		}
	}
	if store.Save("empty", config(`[]`)) == nil || store.Save("none", nil) == nil {
		t.Fatal("saved a backup without a layout")
	}
}
