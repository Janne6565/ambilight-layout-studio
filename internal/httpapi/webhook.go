package httpapi

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

// webhook activates the layout that a secret address belongs to. It is meant for home automation, so
// the address itself is the login.
func (s *Server) webhook(w http.ResponseWriter, r *http.Request) {
	workspace, err := s.Store.Load()
	if err != nil {
		slog.Error("load workspace", "err", err)
		problem(w, http.StatusInternalServerError, "Die gespeicherten Daten konnten nicht gelesen werden.")
		return
	}
	layout, ok := workspace.FindWebhook(r.PathValue("token"))
	if !ok {
		problem(w, http.StatusNotFound, "Dieser Webhook existiert nicht.")
		return
	}
	if layout.SetupID != workspace.CurrentSetupID {
		codedProblem(w, http.StatusConflict, "setup", "Das Layout gehört zu einem anderen Aufbau.")
		return
	}
	wanted := toLEDs(workspace.Compiled[layout.ID])
	leds, err := hyperhdr.EncodeLayout(wanted)
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	status, err := s.HyperHDR.Status(r.Context())
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	// Automations repeat themselves. Every write reloads HyperHDR and wears the SD card.
	if hyperhdr.SameLayout(status.LEDs, wanted) {
		respondActivated(w, layout.Name, false)
		return
	}
	// Frequent switching must not push the other backups out of the list, so states that the studio
	// can produce again are kept apart.
	backups, previous := s.HyperHDRBackups, "Unbekanntes Layout"
	for _, other := range workspace.Layouts {
		if zones, ok := workspace.Compiled[other.ID]; ok && hyperhdr.SameLayout(status.LEDs, toLEDs(zones)) {
			backups, previous = s.WebhookBackups, other.Name
			break
		}
	}
	if err := s.change(r.Context(), leds, previous, backups); err != nil {
		if errors.Is(err, hyperhdr.ErrLogin) {
			slog.Warn("webhook needs a HyperHDR login in the studio")
		}
		hyperhdrProblem(w, err)
		return
	}
	respondActivated(w, layout.Name, true)
}

func respondActivated(w http.ResponseWriter, layout string, changed bool) {
	respond(w, http.StatusOK, struct {
		Layout  string `json:"layout"`
		Changed bool   `json:"changed"`
	}{layout, changed})
}

func toLEDs(zones []store.Zone) []hyperhdr.LED {
	leds := make([]hyperhdr.LED, len(zones))
	for i, zone := range zones {
		leds[i] = hyperhdr.LED{HMin: zone.HMin, HMax: zone.HMax, VMin: zone.VMin, VMax: zone.VMax, Disabled: zone.Disabled}
	}
	return leds
}

// withoutCompiled leaves out what only the server needs.
func withoutCompiled(workspace store.Workspace) store.Workspace {
	workspace.Compiled = nil
	return workspace
}
