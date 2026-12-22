// Package store keeps the workspace in a single JSON file.
package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

const (
	schemaVersion   = 1
	workspaceFile   = "workspace.json"
	historyDir      = "history"
	historyFilename = "workspace-2006-01-02.json"
	historyDays     = 30
)

// ErrConflict means that somebody else saved in the meantime.
var ErrConflict = errors.New("the workspace changed in the meantime")

// ValidationError wraps a problem with the submitted workspace.
type ValidationError struct{ Err error }

func (e ValidationError) Error() string { return e.Err.Error() }
func (e ValidationError) Unwrap() error { return e.Err }

// Store reads and writes the workspace.
type Store struct {
	dir string
	now func() time.Time
	mu  sync.Mutex
}

// Open prepares the data directory.
func Open(dir string) (*Store, error) {
	if err := os.MkdirAll(filepath.Join(dir, historyDir), 0o700); err != nil {
		return nil, fmt.Errorf("create data directory: %w", err)
	}
	return &Store{dir: dir, now: time.Now}, nil
}

// Load returns the stored workspace, or an empty one with version 0 before the first save.
func (s *Store) Load() (Workspace, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.load()
}

// Save replaces the workspace if its version still matches and returns the stored result.
func (s *Store) Save(next Workspace) (Workspace, error) {
	if err := next.Validate(); err != nil {
		return Workspace{}, ValidationError{err}
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	current, err := s.load()
	if err != nil {
		return Workspace{}, err
	}
	if current.Version != next.Version {
		return Workspace{}, ErrConflict
	}
	if current.Version > 0 {
		if err := s.snapshot(); err != nil {
			return Workspace{}, err
		}
	}
	next.Version++
	if next.Webhooks == nil {
		next.Webhooks = map[string]string{}
	}
	data, err := json.Marshal(next)
	if err != nil {
		return Workspace{}, fmt.Errorf("encode workspace: %w", err)
	}
	if err := WriteFileAtomic(s.path(), data); err != nil {
		return Workspace{}, err
	}
	return next, nil
}

func (s *Store) path() string { return filepath.Join(s.dir, workspaceFile) }

func (s *Store) load() (Workspace, error) {
	data, err := os.ReadFile(s.path())
	if errors.Is(err, fs.ErrNotExist) {
		return Workspace{Schema: schemaVersion, Setups: []Setup{}, Layouts: []Layout{}, Webhooks: map[string]string{}}, nil
	}
	if err != nil {
		return Workspace{}, fmt.Errorf("read workspace: %w", err)
	}
	var workspace Workspace
	if err := json.Unmarshal(data, &workspace); err != nil {
		return Workspace{}, fmt.Errorf("decode %s: %w", s.path(), err)
	}
	if workspace.Schema != schemaVersion {
		return Workspace{}, fmt.Errorf("%s has schema %d, this version needs %d", s.path(), workspace.Schema, schemaVersion)
	}
	if workspace.Webhooks == nil {
		// Written by a version without webhooks.
		workspace.Webhooks = map[string]string{}
	}
	return workspace, nil
}

// snapshot keeps the state from before the first save of each day.
func (s *Store) snapshot() error {
	target := filepath.Join(s.dir, historyDir, s.now().Format(historyFilename))
	if _, err := os.Stat(target); err == nil {
		return nil
	}
	data, err := os.ReadFile(s.path())
	if err != nil {
		return fmt.Errorf("read workspace for snapshot: %w", err)
	}
	if err := WriteFileAtomic(target, data); err != nil {
		return err
	}
	files, err := filepath.Glob(filepath.Join(s.dir, historyDir, "workspace-*.json"))
	if err != nil {
		return fmt.Errorf("list snapshots: %w", err)
	}
	sort.Strings(files)
	for len(files) > historyDays {
		if err := os.Remove(files[0]); err != nil {
			return fmt.Errorf("remove old snapshot: %w", err)
		}
		files = files[1:]
	}
	return nil
}

// WriteFileAtomic writes to a temporary file first, so a power cut never leaves half a file behind.
func WriteFileAtomic(path string, data []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return fmt.Errorf("create temporary file: %w", err)
	}
	defer func() { _ = os.Remove(file.Name()) }()
	if _, err := file.Write(data); err != nil {
		_ = file.Close()
		return fmt.Errorf("write %s: %w", path, err)
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		return fmt.Errorf("sync %s: %w", path, err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close %s: %w", path, err)
	}
	if err := os.Rename(file.Name(), path); err != nil {
		return fmt.Errorf("replace %s: %w", path, err)
	}
	if dir, err := os.Open(filepath.Dir(path)); err == nil {
		_ = dir.Sync()
		_ = dir.Close()
	}
	return nil
}
