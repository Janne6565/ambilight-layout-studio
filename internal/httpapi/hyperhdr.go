package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
)

// HyperHDR ignores shorter passwords without counting them as an attempt.
const minPasswordLength = 8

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

func hyperhdrProblem(w http.ResponseWriter, err error) {
	status, code, text := http.StatusInternalServerError, "failed", "Unerwarteter Fehler bei der Verbindung zu HyperHDR."
	switch {
	case errors.Is(err, hyperhdr.ErrLogin):
		// Not 401, which means that the studio's own login has expired.
		status, code, text = http.StatusConflict, "login", "HyperHDR verlangt für das Live-Bild einmalig dein Passwort."
	case errors.Is(err, hyperhdr.ErrPassword):
		status, code, text = http.StatusUnprocessableEntity, "password", "HyperHDR hat das Passwort abgelehnt."
	case errors.Is(err, hyperhdr.ErrBlocked):
		status, code, text = http.StatusUnprocessableEntity, "blocked", "HyperHDR sperrt Anmeldungen nach zu vielen Versuchen. Warte etwa zehn Minuten."
	case errors.Is(err, hyperhdr.ErrNoSignal):
		status, code, text = http.StatusServiceUnavailable, "noSignal", "HyperHDR empfängt gerade kein Bild."
	case errors.Is(err, hyperhdr.ErrUnreachable):
		status, code, text = http.StatusBadGateway, "unreachable", "HyperHDR ist nicht erreichbar."
	default:
		slog.Error("hyperhdr", "err", err)
	}
	respond(w, status, map[string]string{"error": text, "code": code})
}
