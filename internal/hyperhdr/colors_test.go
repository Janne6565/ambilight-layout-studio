package hyperhdr

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"
)

func TestColorsAreSentOnlyWhenTheyChange(t *testing.T) {
	fake, client := start(t)
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	var got []string
	err := client.Colors(ctx, func(colors json.RawMessage) error {
		got = append(got, string(colors))
		if len(got) == 2 {
			cancel()
		}
		return nil
	})
	if ctx.Err() == nil || err == nil {
		t.Fatalf("ended early: %v", err)
	}
	if len(got) != 2 || got[0] != "[1,2,3]" || got[1] != "[4,5,6]" {
		t.Fatalf("got %v", got)
	}
	deadline := time.Now().Add(2 * time.Second)
	for fake.connections.Load() != 0 {
		if time.Now().After(deadline) {
			t.Fatal("the connection stays open")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestColorsStopWhenTheReceiverIsGone(t *testing.T) {
	_, client := start(t)
	gone := errors.New("gone")
	if err := client.Colors(t.Context(), func(json.RawMessage) error { return gone }); !errors.Is(err, gone) {
		t.Fatalf("got %v", err)
	}
}
