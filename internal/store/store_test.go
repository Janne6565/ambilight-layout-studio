package store

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func sample() Workspace {
	output := "o1"
	return Workspace{
		Schema:         schemaVersion,
		CurrentSetupID: "a1",
		Setups: []Setup{{
			ID: "a1", Name: "Test", Screen: Screen{Width: 249, Height: 140, Ratio: "16:9"},
			Segments: []Segment{{ID: "s1", Name: "Unten", Side: "bottom", Count: 48, Density: 24, Length: 200, Computed: "length", OutputID: &output, Missing: []int{}, Off: []int{}}},
			Outputs:  []Output{{ID: "o1", GPIO: 16}},
		}},
		Layouts: []Layout{{ID: "l1", SetupID: "a1", Name: "Präzise", Sampling: map[string]Sampling{"s1": {Mode: "precise", Depth: 8, VibeWidth: 24, VibeDepth: 28, ZoneNumber: 6}}}},
	}
}

func open(t *testing.T) *Store {
	t.Helper()
	store, err := Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	return store
}

func TestSaveAndLoad(t *testing.T) {
	store := open(t)
	empty, err := store.Load()
	if err != nil || empty.Version != 0 || len(empty.Setups) != 0 {
		t.Fatalf("expected an empty workspace, got %+v, %v", empty, err)
	}
	saved, err := store.Save(sample())
	if err != nil || saved.Version != 1 {
		t.Fatalf("save: version %d, %v", saved.Version, err)
	}
	loaded, err := store.Load()
	if err != nil || loaded.Layouts[0].Name != "Präzise" {
		t.Fatalf("load: %+v, %v", loaded, err)
	}
}

func TestSaveRejectsStaleVersion(t *testing.T) {
	store := open(t)
	if _, err := store.Save(sample()); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Save(sample()); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected a conflict, got %v", err)
	}
}

func TestSaveRejectsBrokenReferences(t *testing.T) {
	cases := map[string]func(*Workspace){
		"layout without setup":  func(w *Workspace) { w.Layouts[0].SetupID = "nope" },
		"unknown current setup": func(w *Workspace) { w.CurrentSetupID = "nope" },
		"unknown active layout": func(w *Workspace) { id := "nope"; w.ActiveLayoutID = &id },
		"unknown output":        func(w *Workspace) { id := "nope"; w.Setups[0].Segments[0].OutputID = &id },
		"marked LED too high":   func(w *Workspace) { w.Setups[0].Segments[0].Off = []int{48} },
	}
	for name, breakIt := range cases {
		t.Run(name, func(t *testing.T) {
			workspace := sample()
			breakIt(&workspace)
			var invalid ValidationError
			if _, err := open(t).Save(workspace); !errors.As(err, &invalid) {
				t.Fatalf("expected a validation error, got %v", err)
			}
		})
	}
}

func TestCorruptFileIsNeverOverwritten(t *testing.T) {
	store := open(t)
	path := filepath.Join(store.dir, workspaceFile)
	if err := os.WriteFile(path, []byte("{broken"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Save(sample()); err == nil {
		t.Fatal("expected an error")
	}
	if data, _ := os.ReadFile(path); string(data) != "{broken" {
		t.Fatal("the broken file was replaced")
	}
}

func TestSnapshotsAreDailyAndPruned(t *testing.T) {
	store := open(t)
	day := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	store.now = func() time.Time { return day }
	workspace := sample()
	for range 40 {
		for range 2 {
			saved, err := store.Save(workspace)
			if err != nil {
				t.Fatal(err)
			}
			workspace = saved
		}
		day = day.AddDate(0, 0, 1)
	}
	files, _ := filepath.Glob(filepath.Join(store.dir, historyDir, "*.json"))
	if len(files) != historyDays {
		t.Fatalf("expected %d snapshots, got %d", historyDays, len(files))
	}
}
