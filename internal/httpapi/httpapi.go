// Package httpapi serves the JSON API and the embedded web app.
package httpapi

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"path"
	"strings"

	"github.com/Janne6565/ambilight-layout-studio/internal/auth"
	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

const maxBody = 16 << 20

const contentSecurityPolicy = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
	"font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

// Server wires the endpoints together.
type Server struct {
	store    *store.Store
	auth     *auth.Authenticator
	hyperhdr *hyperhdr.Client
	backups  *backup.Store
	assets   fs.FS
	version  string
}

// New creates the server. assets is the built web app.
func New(store *store.Store, auth *auth.Authenticator, hyperhdr *hyperhdr.Client, backups *backup.Store, assets fs.FS, version string) *Server {
	return &Server{store: store, auth: auth, hyperhdr: hyperhdr, backups: backups, assets: assets, version: version}
}

// Handler returns the complete HTTP handler.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	s.auth.Register(mux)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	mux.HandleFunc("GET /api/session", s.session)
	mux.HandleFunc("GET /api/workspace", s.protected(s.getWorkspace))
	mux.HandleFunc("PUT /api/workspace", s.protected(s.putWorkspace))
	mux.HandleFunc("GET /api/hyperhdr/frame", s.protected(s.hyperhdrFrame))
	mux.HandleFunc("GET /api/hyperhdr/colors", s.protected(s.hyperhdrColors))
	mux.HandleFunc("GET /api/hyperhdr/status", s.protected(s.hyperhdrStatus))
	mux.HandleFunc("PUT /api/hyperhdr/layout", s.protected(s.activateLayout))
	mux.HandleFunc("GET /api/hyperhdr/backups", s.protected(s.listBackups))
	mux.HandleFunc("POST /api/hyperhdr/backups/{id}/restore", s.protected(s.restoreBackup))
	mux.HandleFunc("POST /api/hyperhdr/login", s.protected(s.hyperhdrLogin))
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, _ *http.Request) { problem(w, http.StatusNotFound, "Nicht gefunden.") })
	mux.HandleFunc("GET /", s.app)
	// Cookies ignore the port, so another service on the Pi counts as the same site. Comparing the
	// origin is what keeps its pages from writing here.
	return headers(http.NewCrossOriginProtection().Handler(mux))
}

func (s *Server) session(w http.ResponseWriter, r *http.Request) {
	user, ok := s.auth.User(r)
	response := struct {
		Authenticated bool   `json:"authenticated"`
		Name          string `json:"name,omitempty"`
		Version       string `json:"version"`
	}{ok, user.Name, s.version}
	respond(w, http.StatusOK, response)
}

func (s *Server) getWorkspace(w http.ResponseWriter, _ *http.Request) {
	workspace, err := s.store.Load()
	if err != nil {
		slog.Error("load workspace", "err", err)
		problem(w, http.StatusInternalServerError, "Die gespeicherten Daten konnten nicht gelesen werden.")
		return
	}
	respond(w, http.StatusOK, workspace)
}

func (s *Server) putWorkspace(w http.ResponseWriter, r *http.Request) {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	decoder.DisallowUnknownFields()
	var workspace store.Workspace
	if err := decoder.Decode(&workspace); err != nil {
		problem(w, http.StatusBadRequest, "Die Anfrage ist kein gültiger Arbeitsbereich.")
		return
	}
	saved, err := s.store.Save(workspace)
	var invalid store.ValidationError
	switch {
	case errors.Is(err, store.ErrConflict):
		problem(w, http.StatusConflict, "Die Daten wurden in einem anderen Fenster geändert.")
	case errors.As(err, &invalid):
		problem(w, http.StatusUnprocessableEntity, "Ungültige Daten: "+invalid.Error())
	case err != nil:
		slog.Error("save workspace", "err", err)
		problem(w, http.StatusInternalServerError, "Speichern fehlgeschlagen.")
	default:
		respond(w, http.StatusOK, saved)
	}
}

// app serves the web app. Unknown paths get index.html, because the browser does the routing.
func (s *Server) app(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if info, err := fs.Stat(s.assets, name); err != nil || info.IsDir() {
		if strings.HasPrefix(name, "assets/") {
			http.NotFound(w, r)
			return
		}
		name = "index.html"
	}
	if strings.HasPrefix(name, "assets/") {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "no-cache")
	}
	http.ServeFileFS(w, r, s.assets, name)
}

func (s *Server) protected(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.auth.User(r); !ok {
			problem(w, http.StatusUnauthorized, "Bitte melde dich an.")
			return
		}
		next(w, r)
	}
}

func headers(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", contentSecurityPolicy)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		next.ServeHTTP(w, r)
	})
}

func respond(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Debug("write response", "err", err)
	}
}

func problem(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}
