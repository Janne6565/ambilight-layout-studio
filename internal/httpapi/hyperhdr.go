package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
)

// HyperHDR ignores shorter passwords without counting them as an attempt.
const (
	minPasswordLength = 8
	maxLayoutName     = 120
	eventTimeout      = 5 * time.Second
)

func (s *Server) hyperhdrFrame(w http.ResponseWriter, r *http.Request) {
	frame, err := s.hyperhdr.Frame(r.Context())
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(frame)
}

// hyperhdrColors streams the LED colours as server-sent events until the browser leaves.
func (s *Server) hyperhdrColors(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	stream := http.NewResponseController(w)
	send := func(format string, data []byte) error {
		// The stream outlives the server's write timeout, a single event does not.
		if err := stream.SetWriteDeadline(time.Now().Add(eventTimeout)); err != nil {
			return err
		}
		if _, err := fmt.Fprintf(w, format, data); err != nil {
			return err
		}
		return stream.Flush()
	}
	err := s.hyperhdr.Colors(r.Context(), func(colors json.RawMessage) error { return send("data: %s\n\n", colors) })
	if r.Context().Err() != nil {
		return
	}
	// EventSource hides the status and body of failed requests, so problems travel as an event.
	_, _, text := describe(err)
	if data, err := json.Marshal(text); err == nil {
		_ = send("event: problem\ndata: %s\n\n", data)
	}
}

func (s *Server) hyperhdrLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&body); err != nil {
		problem(w, http.StatusBadRequest, "Die Anfrage ist ungültig.")
		return
	}
	if len(body.Password) < minPasswordLength {
		problem(w, http.StatusUnprocessableEntity, "HyperHDR-Passwörter haben mindestens 8 Zeichen.")
		return
	}
	if err := s.hyperhdr.Login(r.Context(), body.Password); err != nil {
		hyperhdrProblem(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) hyperhdrStatus(w http.ResponseWriter, r *http.Request) {
	status, err := s.hyperhdr.Status(r.Context())
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	respond(w, http.StatusOK, status)
}

// activateLayout puts a layout on HyperHDR. Previous names the running one for the backup list.
func (s *Server) activateLayout(w http.ResponseWriter, r *http.Request) {
	var body struct {
		LEDs     []hyperhdr.LED `json:"leds"`
		Previous string         `json:"previous"`
	}
	if !decode(w, r, &body) {
		return
	}
	leds, err := hyperhdr.EncodeLayout(body.LEDs)
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	s.apply(r.Context(), w, leds, body.Previous)
}

func (s *Server) listBackups(w http.ResponseWriter, _ *http.Request) {
	list, err := s.backups.List()
	if err != nil {
		slog.Error("list backups", "err", err)
		problem(w, http.StatusInternalServerError, "Die Sicherungen konnten nicht gelesen werden.")
		return
	}
	respond(w, http.StatusOK, list)
}

func (s *Server) restoreBackup(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Previous string `json:"previous"`
	}
	if !decode(w, r, &body) {
		return
	}
	saved, err := s.backups.Get(r.PathValue("id"))
	if errors.Is(err, backup.ErrNotFound) {
		problem(w, http.StatusNotFound, "Diese Sicherung gibt es nicht mehr.")
		return
	}
	if err != nil {
		hyperhdrProblem(w, err)
		return
	}
	s.apply(r.Context(), w, saved.LEDs(), body.Previous)
}

func (s *Server) apply(ctx context.Context, w http.ResponseWriter, leds json.RawMessage, previous string) {
	if name := []rune(previous); len(name) > maxLayoutName {
		previous = string(name[:maxLayoutName])
	}
	err := s.hyperhdr.Apply(ctx, leds, func(config map[string]json.RawMessage) error {
		return s.backups.Save(previous, config)
	})
	if err != nil {
		slog.Warn("change HyperHDR layout", "err", err)
		hyperhdrProblem(w, err)
		return
	}
	slog.Info("changed HyperHDR layout", "previous", previous)
	w.WriteHeader(http.StatusNoContent)
}

func decode(w http.ResponseWriter, r *http.Request, target any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		problem(w, http.StatusBadRequest, "Die Anfrage ist ungültig.")
		return false
	}
	return true
}

func hyperhdrProblem(w http.ResponseWriter, err error) {
	status, code, text := describe(err)
	respond(w, status, map[string]string{"error": text, "code": code})
}

func describe(err error) (status int, code, text string) {
	status, code, text = http.StatusInternalServerError, "failed", "Unerwarteter Fehler, an HyperHDR wurde nichts geändert."
	switch {
	case errors.Is(err, hyperhdr.ErrLogin):
		// Not 401, which means that the studio's own login has expired.
		status, code, text = http.StatusConflict, "login", "HyperHDR verlangt einmalig dein Passwort."
	case errors.Is(err, hyperhdr.ErrPassword):
		status, code, text = http.StatusUnprocessableEntity, "password", "HyperHDR hat das Passwort abgelehnt."
	case errors.Is(err, hyperhdr.ErrBlocked):
		status, code, text = http.StatusUnprocessableEntity, "blocked", "HyperHDR sperrt Anmeldungen nach zu vielen Versuchen. Warte etwa zehn Minuten."
	case errors.Is(err, hyperhdr.ErrNoSignal):
		status, code, text = http.StatusServiceUnavailable, "noSignal", "HyperHDR empfängt gerade kein Bild."
	case errors.Is(err, hyperhdr.ErrInvalidLayout):
		status, code, text = http.StatusUnprocessableEntity, "invalid", "Das Layout enthält ungültige Werte und wurde nicht übertragen."
	case errors.Is(err, hyperhdr.ErrRejected):
		status, code, text = http.StatusBadGateway, "rejected", "HyperHDR hat das Layout abgelehnt. Es wurde nichts geändert."
	// Before ErrUnreachable: a connection lost after sending is both.
	case errors.Is(err, hyperhdr.ErrUnconfirmed):
		status, code, text = http.StatusBadGateway, "unconfirmed",
			"Das Layout wurde gesendet, aber HyperHDR meldet danach etwas anderes oder antwortet nicht. Prüfe HyperHDR. Das vorherige Layout liegt in den Sicherungen."
	case errors.Is(err, hyperhdr.ErrUnreachable):
		status, code, text = http.StatusBadGateway, "unreachable", "HyperHDR ist nicht erreichbar."
	default:
		slog.Error("hyperhdr", "err", err)
	}
	return status, code, text
}
