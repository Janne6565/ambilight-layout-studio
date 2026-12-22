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
	"github.com/Janne6565/ambilight-layout-studio/internal/wled"
)

const maxBody = 16 << 20

const contentSecurityPolicy = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
	"font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

// Services is everything the endpoints work with.
type Services struct {
	Store           *store.Store
	Auth            *auth.Authenticator
	HyperHDR        *hyperhdr.Client
	HyperHDRBackups *backup.Store
	// WebhookBackups holds the states that webhooks replaced.
	WebhookBackups *backup.Store
	WLED           *wled.Client
	WLEDBackups    *backup.Store
	// Assets is the built web app.
	Assets  fs.FS
	Version string
}

// Server wires the endpoints together.
type Server struct{ Services }

// New creates the server.
func New(services Services) *Server { return &Server{services} }

// Handler returns the complete HTTP handler.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	s.Auth.Register(mux)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	mux.HandleFunc("GET /api/session", s.session)
	mux.HandleFunc("GET /api/workspace", s.protected(s.getWorkspace))
	mux.HandleFunc("PUT /api/workspace", s.protected(s.putWorkspace))
	mux.HandleFunc("GET /api/hyperhdr/frame", s.protected(s.hyperhdrFrame))
	mux.HandleFunc("GET /api/hyperhdr/colors", s.protected(s.hyperhdrColors))
	mux.HandleFunc("GET /api/hyperhdr/status", s.protected(s.hyperhdrStatus))
	mux.HandleFunc("PUT /api/hyperhdr/layout", s.protected(s.activateLayout))
	mux.HandleFunc("GET /api/hyperhdr/backups", s.protected(listBackups(s.HyperHDRBackups)))
	mux.HandleFunc("POST /api/hyperhdr/backups/{id}/restore", s.protected(s.restoreBackup))
	mux.HandleFunc("POST /api/hyperhdr/login", s.protected(s.hyperhdrLogin))
	mux.HandleFunc("GET /api/wled/status", s.protected(s.wledStatus))
	mux.HandleFunc("PUT /api/wled/outputs", s.protected(s.changeOutputs))
	mux.HandleFunc("GET /api/wled/backups", s.protected(listBackups(s.WLEDBackups)))
	mux.HandleFunc("POST /api/wled/backups/{id}/restore", s.protected(s.restoreOutputs))
	mux.HandleFunc("POST /hook/{token}", s.webhook)
	mux.HandleFunc("GET /hook/", func(w http.ResponseWriter, _ *http.Request) {
		problem(w, http.StatusMethodNotAllowed, "Webhooks brauchen die Methode POST.")
	})
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, _ *http.Request) { problem(w, http.StatusNotFound, "Nicht gefunden.") })
	mux.HandleFunc("GET /", s.app)
	// Cookies ignore the port, so another service on the Pi counts as the same site. Comparing the
	// origin is what keeps its pages from writing here.
	return headers(http.NewCrossOriginProtection().Handler(mux))
}

func (s *Server) session(w http.ResponseWriter, r *http.Request) {
	user, ok := s.Auth.User(r)
	response := struct {
		Authenticated bool   `json:"authenticated"`
		Name          string `json:"name,omitempty"`
		Version       string `json:"version"`
	}{ok, user.Name, s.Version}
	respond(w, http.StatusOK, response)
}

func (s *Server) getWorkspace(w http.ResponseWriter, _ *http.Request) {
	workspace, err := s.Store.Load()
	if err != nil {
		slog.Error("load workspace", "err", err)
		problem(w, http.StatusInternalServerError, "Die gespeicherten Daten konnten nicht gelesen werden.")
		return
	}
	respond(w, http.StatusOK, withoutCompiled(workspace))
}

func (s *Server) putWorkspace(w http.ResponseWriter, r *http.Request) {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	decoder.DisallowUnknownFields()
	var workspace store.Workspace
	if err := decoder.Decode(&workspace); err != nil {
		problem(w, http.StatusBadRequest, "Die Anfrage ist kein gültiger Arbeitsbereich.")
		return
	}
	saved, err := s.Store.Save(workspace)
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
		respond(w, http.StatusOK, withoutCompiled(saved))
	}
}

// app serves the web app. Unknown paths get index.html, because the browser does the routing.
func (s *Server) app(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if info, err := fs.Stat(s.Assets, name); err != nil || info.IsDir() {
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
	http.ServeFileFS(w, r, s.Assets, name)
}

func (s *Server) protected(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.Auth.User(r); !ok {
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

// codedProblem adds a code for problems the web app reacts to.
func codedProblem(w http.ResponseWriter, status int, code, message string) {
	respond(w, status, map[string]string{"error": message, "code": code})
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
