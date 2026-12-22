package httpapi

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"github.com/Janne6565/ambilight-layout-studio/internal/wled"
)

func (s *Server) wledStatus(w http.ResponseWriter, r *http.Request) {
	status, err := s.WLED.Status(r.Context())
	if err != nil {
		wledProblem(w, err)
		return
	}
	respond(w, http.StatusOK, status)
}

// changeOutputs sets pins, LED counts and directions in WLED.
func (s *Server) changeOutputs(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Outputs []wled.Output `json:"outputs"`
	}
	if !decode(w, r, &body) {
		return
	}
	finishOutputs(w, s.WLED.Apply(r.Context(), body.Outputs, s.backUpOutputs))
}

func (s *Server) restoreOutputs(w http.ResponseWriter, r *http.Request) {
	if saved, ok := findBackup(w, r, s.WLEDBackups); ok {
		finishOutputs(w, s.WLED.Restore(r.Context(), saved.Config, s.backUpOutputs))
	}
}

func (s *Server) backUpOutputs(config wled.Config) error {
	status, err := wled.Describe(config)
	if err != nil {
		return err
	}
	names := make([]string, 0, len(status.Outputs))
	for _, output := range status.Outputs {
		name := fmt.Sprintf("GPIO %d: %d", output.GPIO, output.Count)
		if output.Reversed {
			name += " umgekehrt"
		}
		names = append(names, name)
	}
	return s.WLEDBackups.Save(strings.Join(names, ", "), status.Total, config)
}

func finishOutputs(w http.ResponseWriter, err error) {
	if err != nil {
		slog.Warn("change WLED outputs", "err", err)
		wledProblem(w, err)
		return
	}
	slog.Info("changed WLED outputs")
	w.WriteHeader(http.StatusNoContent)
}

func wledProblem(w http.ResponseWriter, err error) {
	status, code, text := http.StatusInternalServerError, "failed", "Unerwarteter Fehler, an WLED wurde nichts geändert."
	switch {
	case errors.Is(err, wled.ErrNotConfigured):
		status, code, text = http.StatusConflict, "notConfigured", "Die Adresse von WLED ist nicht eingerichtet (STUDIO_WLED_URL auf dem Pi)."
	case errors.Is(err, wled.ErrLocked):
		status, code, text = http.StatusConflict, "locked", "WLED ist mit einer PIN gesperrt. Entsperre es in der WLED-Oberfläche und versuche es gleich danach noch einmal."
	case errors.Is(err, wled.ErrUnsupported):
		status, code, text = http.StatusUnprocessableEntity, "unsupported", "WLED hat Ausgänge, die das Studio nicht abbilden kann. Stelle sie in der WLED-Oberfläche ein."
	case errors.Is(err, wled.ErrInvalidOutputs):
		status, code, text = http.StatusUnprocessableEntity, "invalid", "Die Ausgänge im Aufbau sind ungültig. An WLED wurde nichts geändert."
	case errors.Is(err, wled.ErrRejected):
		status, code, text = http.StatusBadGateway, "rejected", "WLED hat die Änderung abgelehnt. Es wurde nichts geändert."
	// Before ErrUnreachable: a connection lost after sending is both.
	case errors.Is(err, wled.ErrUnconfirmed):
		status, code, text = http.StatusBadGateway, "unconfirmed",
			"Die Ausgänge wurden gesendet, aber WLED meldet danach etwas anderes oder antwortet nicht. Vielleicht ist ein GPIO dort schon belegt. Der vorherige Stand liegt in den Sicherungen."
	case errors.Is(err, wled.ErrUnreachable):
		status, code, text = http.StatusBadGateway, "unreachable", "WLED ist nicht erreichbar."
	default:
		slog.Error("wled", "err", err)
	}
	codedProblem(w, status, code, text)
}
