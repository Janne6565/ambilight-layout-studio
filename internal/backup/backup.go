// Package backup keeps what ran on HyperHDR before the studio changed it.
package backup

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

const (
	directory = "backups"
	extension = ".json"
	idFormat  = "20060102T150405.000000"
	keep      = 50
)

// ErrNotFound means that there is no backup with this id.
var ErrNotFound = errors.New("backup not found")

var validID = regexp.MustCompile(`^\d{8}T\d{6}\.\d{6}$`)

// Info describes a backup without its content.
type Info struct {
	ID        string    `json:"id"`
	CreatedAt time.Time `json:"createdAt"`
	// Name is the layout that was running, as far as the studio knew it.
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// Backup holds the complete configuration as a safety net. Only its layout is ever restored.
type Backup struct {
	Info
	Config map[string]json.RawMessage `json:"config"`
}

// LEDs returns the layout exactly as HyperHDR had it.
func (b Backup) LEDs() json.RawMessage { return b.Config["leds"] }

// Store keeps backups as files.
type Store struct {
	dir string
	now func() time.Time
}

// Open prepares the backup directory.
func Open(dataDir string) (*Store, error) {
	dir := filepath.Join(dataDir, directory)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, fmt.Errorf("create backup directory: %w", err)
	}
	return &Store{dir: dir, now: time.Now}, nil
}

// Save writes a backup of a HyperHDR configuration.
func (s *Store) Save(name string, config map[string]json.RawMessage) error {
	var leds []json.RawMessage
	if err := json.Unmarshal(config["leds"], &leds); err != nil || len(leds) == 0 {
		return errors.New("the configuration contains no layout")
	}
	now := s.now().UTC()
	backup := Backup{Info{ID: now.Format(idFormat), CreatedAt: now, Name: name, Count: len(leds)}, config}
	data, err := json.Marshal(backup)
	if err != nil {
		return fmt.Errorf("encode backup: %w", err)
	}
	if err := store.WriteFileAtomic(s.path(backup.ID), data); err != nil {
		return err
	}
	return s.prune()
}

// List returns all backups, newest first.
func (s *Store) List() ([]Info, error) {
	ids, err := s.ids()
	if err != nil {
		return nil, err
	}
	list := make([]Info, 0, len(ids))
	for i := len(ids) - 1; i >= 0; i-- {
		backup, err := s.Get(ids[i])
		if err != nil {
			return nil, err
		}
		list = append(list, backup.Info)
	}
	return list, nil
}

// Get reads one backup.
func (s *Store) Get(id string) (Backup, error) {
	if !validID.MatchString(id) {
		return Backup{}, ErrNotFound
	}
	data, err := os.ReadFile(s.path(id))
	if errors.Is(err, fs.ErrNotExist) {
		return Backup{}, ErrNotFound
	}
	if err != nil {
		return Backup{}, fmt.Errorf("read backup: %w", err)
	}
	var backup Backup
	if err := json.Unmarshal(data, &backup); err != nil {
		return Backup{}, fmt.Errorf("decode backup %s: %w", id, err)
	}
	return backup, nil
}

func (s *Store) path(id string) string { return filepath.Join(s.dir, id+extension) }

// ids returns all backup ids, oldest first.
func (s *Store) ids() ([]string, error) {
	entries, err := os.ReadDir(s.dir)
	if err != nil {
		return nil, fmt.Errorf("list backups: %w", err)
	}
	var ids []string
	for _, entry := range entries {
		if id, ok := strings.CutSuffix(entry.Name(), extension); ok && validID.MatchString(id) {
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	return ids, nil
}

// prune removes old backups, but never the very first one: it holds the layout from before the studio.
func (s *Store) prune() error {
	ids, err := s.ids()
	if err != nil {
		return err
	}
	for len(ids) > keep {
		if err := os.Remove(s.path(ids[1])); err != nil {
			return fmt.Errorf("remove old backup: %w", err)
		}
		ids = append(ids[:1], ids[2:]...)
	}
	return nil
}
