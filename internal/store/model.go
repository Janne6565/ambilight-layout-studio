package store

import (
	"crypto/subtle"
	"errors"
	"fmt"
	"math"
	"regexp"
	"time"
)

// Limits keep a broken client from filling the SD card.
const (
	maxSetups     = 100
	maxLayouts    = 500
	maxSegments   = 100
	maxOutputs    = 32
	maxLEDs       = 5000
	maxNameLength = 120
)

// 32 random bytes in hexadecimal.
var validToken = regexp.MustCompile(`^[0-9a-f]{64}$`)

// Zone is the part of the picture an LED averages. All values are fractions of the picture.
type Zone struct {
	HMin     float64 `json:"hmin"`
	HMax     float64 `json:"hmax"`
	VMin     float64 `json:"vmin"`
	VMax     float64 `json:"vmax"`
	Disabled bool    `json:"disabled,omitempty"`
}

// Screen is the projection surface in centimetres.
type Screen struct {
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	Ratio  string  `json:"ratio"`
}

// Segment is one physical piece of LED strip. Position is measured from the left or upper picture edge.
type Segment struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Side     string  `json:"side"`
	Count    int     `json:"count"`
	Density  float64 `json:"density"`
	Length   float64 `json:"length"`
	Computed string  `json:"computed"`
	Position float64 `json:"position"`
	Reversed bool    `json:"reversed"`
	OutputID *string `json:"outputId"`
	Missing  []int   `json:"missing"`
	Off      []int   `json:"off"`
}

// Output is one data pin of the LED controller.
type Output struct {
	ID       string `json:"id"`
	GPIO     int    `json:"gpio"`
	Reversed bool   `json:"reversed"`
}

// Setup describes what physically hangs on the wall.
type Setup struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Screen    Screen    `json:"screen"`
	Segments  []Segment `json:"segments"`
	Outputs   []Output  `json:"outputs"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Sampling says how the LEDs of one segment read the picture. All sizes are percentages.
type Sampling struct {
	Mode       string  `json:"mode"`
	Depth      float64 `json:"depth"`
	VibeWidth  float64 `json:"vibeWidth"`
	VibeDepth  float64 `json:"vibeDepth"`
	ZoneNumber int     `json:"zoneNumber"`
}

// Layout belongs to a setup and says how its LEDs sample the picture.
type Layout struct {
	ID          string              `json:"id"`
	SetupID     string              `json:"setupId"`
	Name        string              `json:"name"`
	Sampling    map[string]Sampling `json:"sampling"`
	OverhangOff bool                `json:"overhangOff"`
	Imported    map[string]Zone     `json:"imported"`
	Manual      map[string]Zone     `json:"manual"`
	UpdatedAt   time.Time           `json:"updatedAt"`
}

// Workspace is everything the studio stores. It is saved as one document so that changing a
// setup and recomputing its layouts is a single atomic step.
type Workspace struct {
	Schema         int     `json:"schema"`
	Version        int     `json:"version"`
	CurrentSetupID string  `json:"currentSetupId"`
	ActiveLayoutID *string `json:"activeLayoutId"`
	// WLEDCount is the LED count configured in WLED, if known.
	WLEDCount *int     `json:"wledCount"`
	Setups    []Setup  `json:"setups"`
	Layouts   []Layout `json:"layouts"`
	// Webhooks maps layout ids to the secret in the address that activates them.
	Webhooks map[string]string `json:"webhooks"`
	// Compiled holds the finished zones of the layouts with a webhook. The web app computes them with
	// every save, so that they always match the layouts next to them.
	Compiled map[string][]Zone `json:"compiled,omitempty"`
}

// Validate checks references, ranges and limits.
func (w Workspace) Validate() error {
	if w.Schema != schemaVersion {
		return fmt.Errorf("unsupported schema %d", w.Schema)
	}
	if len(w.Setups) == 0 || len(w.Setups) > maxSetups {
		return fmt.Errorf("between 1 and %d setups are allowed", maxSetups)
	}
	if len(w.Layouts) > maxLayouts {
		return fmt.Errorf("at most %d layouts are allowed", maxLayouts)
	}
	setups := map[string]bool{}
	for _, setup := range w.Setups {
		if setups[setup.ID] {
			return fmt.Errorf("duplicate setup id %q", setup.ID)
		}
		setups[setup.ID] = true
		if err := setup.validate(); err != nil {
			return fmt.Errorf("setup %q: %w", setup.Name, err)
		}
	}
	if !setups[w.CurrentSetupID] {
		return errors.New("the current setup does not exist")
	}
	layouts := map[string]bool{}
	for _, layout := range w.Layouts {
		if layouts[layout.ID] {
			return fmt.Errorf("duplicate layout id %q", layout.ID)
		}
		layouts[layout.ID] = true
		if !setups[layout.SetupID] {
			return fmt.Errorf("layout %q belongs to an unknown setup", layout.Name)
		}
		if err := layout.validate(); err != nil {
			return fmt.Errorf("layout %q: %w", layout.Name, err)
		}
	}
	if w.WLEDCount != nil && (*w.WLEDCount < 1 || *w.WLEDCount > maxLEDs) {
		return errors.New("the WLED count is out of range")
	}
	if w.ActiveLayoutID != nil && !layouts[*w.ActiveLayoutID] {
		return errors.New("the active layout does not exist")
	}
	return w.validateWebhooks(layouts)
}

func (w Workspace) validateWebhooks(layouts map[string]bool) error {
	tokens := map[string]bool{}
	for id, token := range w.Webhooks {
		if !layouts[id] {
			return errors.New("a webhook belongs to an unknown layout")
		}
		if !validToken.MatchString(token) || tokens[token] {
			return errors.New("webhooks need unique tokens")
		}
		tokens[token] = true
		if _, ok := w.Compiled[id]; !ok {
			return errors.New("a layout with a webhook needs its zones")
		}
	}
	for id, zones := range w.Compiled {
		if _, ok := w.Webhooks[id]; !ok {
			return errors.New("only layouts with a webhook store their zones")
		}
		if len(zones) > maxLEDs {
			return fmt.Errorf("at most %d LEDs are allowed", maxLEDs)
		}
	}
	return nil
}

// FindWebhook returns the layout that a webhook token belongs to.
func (w Workspace) FindWebhook(token string) (Layout, bool) {
	for _, layout := range w.Layouts {
		stored := w.Webhooks[layout.ID]
		if stored != "" && subtle.ConstantTimeCompare([]byte(stored), []byte(token)) == 1 {
			return layout, true
		}
	}
	return Layout{}, false
}

func (s Setup) validate() error {
	if err := checkIdentity(s.ID, s.Name); err != nil {
		return err
	}
	if !positive(s.Screen.Width) || !positive(s.Screen.Height) {
		return errors.New("the screen needs a positive size")
	}
	if len(s.Segments) > maxSegments || len(s.Outputs) > maxOutputs {
		return errors.New("too many segments or outputs")
	}
	outputs := map[string]bool{}
	for _, output := range s.Outputs {
		if output.ID == "" || outputs[output.ID] {
			return errors.New("outputs need unique ids")
		}
		outputs[output.ID] = true
	}
	total := 0
	segments := map[string]bool{}
	for _, segment := range s.Segments {
		if segments[segment.ID] {
			return fmt.Errorf("duplicate segment id %q", segment.ID)
		}
		segments[segment.ID] = true
		if err := segment.validate(outputs); err != nil {
			return fmt.Errorf("segment %q: %w", segment.Name, err)
		}
		total += segment.Count
	}
	if total > maxLEDs {
		return fmt.Errorf("at most %d LEDs are allowed", maxLEDs)
	}
	return nil
}

func (s Segment) validate(outputs map[string]bool) error {
	if err := checkIdentity(s.ID, s.Name); err != nil {
		return err
	}
	if !oneOf(s.Side, "bottom", "left", "top", "right") {
		return fmt.Errorf("unknown side %q", s.Side)
	}
	if !oneOf(s.Computed, "count", "density", "length") {
		return fmt.Errorf("unknown computed value %q", s.Computed)
	}
	if s.Count < 1 || s.Count > maxLEDs || !positive(s.Density) || !positive(s.Length) || !finite(s.Position) {
		return errors.New("count, density, length or position is out of range")
	}
	if s.OutputID != nil && !outputs[*s.OutputID] {
		return errors.New("unknown output")
	}
	for _, list := range [][]int{s.Missing, s.Off} {
		if len(list) > s.Count {
			return errors.New("more marked LEDs than LEDs")
		}
		for _, index := range list {
			if index < 0 || index >= s.Count {
				return errors.New("a marked LED does not exist")
			}
		}
	}
	return nil
}

func (l Layout) validate() error {
	if err := checkIdentity(l.ID, l.Name); err != nil {
		return err
	}
	if len(l.Sampling) > maxSegments || len(l.Imported) > maxLEDs || len(l.Manual) > maxLEDs {
		return errors.New("too many entries")
	}
	for _, sampling := range l.Sampling {
		if !oneOf(sampling.Mode, "precise", "vibe", "zones") {
			return fmt.Errorf("unknown mode %q", sampling.Mode)
		}
		if !positive(sampling.Depth) || !positive(sampling.VibeWidth) || !positive(sampling.VibeDepth) || sampling.ZoneNumber < 1 {
			return errors.New("sampling values must be positive")
		}
	}
	for _, zones := range []map[string]Zone{l.Imported, l.Manual} {
		for _, zone := range zones {
			// Values outside 0..1 are allowed here: an import may contain them and the editor flags them.
			if !finite(zone.HMin) || !finite(zone.HMax) || !finite(zone.VMin) || !finite(zone.VMax) {
				return errors.New("a zone value is not a number")
			}
		}
	}
	return nil
}

func checkIdentity(id, name string) error {
	if id == "" || len(id) > 64 {
		return errors.New("invalid id")
	}
	if len([]rune(name)) > maxNameLength {
		return fmt.Errorf("the name is longer than %d characters", maxNameLength)
	}
	return nil
}

func oneOf(value string, allowed ...string) bool {
	for _, candidate := range allowed {
		if value == candidate {
			return true
		}
	}
	return false
}

func finite(value float64) bool   { return !math.IsNaN(value) && !math.IsInf(value, 0) }
func positive(value float64) bool { return finite(value) && value > 0 }
