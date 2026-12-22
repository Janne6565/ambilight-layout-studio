// Package auth signs people in through OpenID Connect and keeps them signed in with a cookie.
package auth

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"

	"github.com/Janne6565/ambilight-layout-studio/internal/config"
)

const (
	sessionCookie  = "ambilight_studio_session"
	loginCookie    = "ambilight_studio_login"
	purposeSession = "session"
	purposeLogin   = "login"
	sessionTTL     = 30 * 24 * time.Hour
	loginTTL       = 10 * time.Minute
	providerLimit  = 10 * time.Second
	callbackPath   = "/auth/callback"
)

// User is the signed-in person.
type User struct {
	Subject string `json:"subject"`
	Name    string `json:"name"`
}

type loginState struct {
	State    string `json:"state"`
	Nonce    string `json:"nonce"`
	Verifier string `json:"verifier"`
}

// Authenticator guards the API and serves the login endpoints.
type Authenticator struct {
	cfg    config.Config
	signer *signer

	mu       sync.Mutex
	provider *oidc.Provider
}

// New creates an authenticator. The identity provider is contacted on the first login only, so the
// service also starts without internet.
func New(cfg config.Config) (*Authenticator, error) {
	signer, err := newSigner(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	return &Authenticator{cfg: cfg, signer: signer}, nil
}

// Register adds the login endpoints.
func (a *Authenticator) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /auth/login", a.login)
	mux.HandleFunc("GET "+callbackPath, a.callback)
	mux.HandleFunc("GET /auth/link", a.link)
	mux.HandleFunc("POST /auth/logout", a.logout)
}

// User returns the signed-in person, if any.
func (a *Authenticator) User(r *http.Request) (User, bool) {
	if a.cfg.AuthMode == config.AuthNone {
		return User{Subject: "local", Name: "Lokal"}, true
	}
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return User{}, false
	}
	var user User
	if err := a.signer.open(purposeSession, cookie.Value, &user); err != nil {
		return User{}, false
	}
	return user, true
}

func (a *Authenticator) login(w http.ResponseWriter, r *http.Request) {
	if a.cfg.AuthMode == config.AuthNone {
		http.Redirect(w, r, "/", http.StatusFound)
		return
	}
	// The provider only accepts the public address, and cookies belong to one host.
	if r.Host != a.cfg.PublicURL.Host {
		http.Redirect(w, r, a.cfg.PublicURL.String()+"/auth/login", http.StatusFound)
		return
	}
	flow, err := a.flow(r.Context())
	if err != nil {
		slog.Error("identity provider unreachable", "err", err)
		a.fail(w, r, "unavailable")
		return
	}
	state := loginState{State: randomToken(), Nonce: randomToken(), Verifier: oauth2.GenerateVerifier()}
	sealed, err := a.signer.seal(purposeLogin, loginTTL, state)
	if err != nil {
		slog.Error("seal login state", "err", err)
		a.fail(w, r, "failed")
		return
	}
	a.setCookie(w, loginCookie, sealed, loginTTL)
	http.Redirect(w, r, flow.AuthCodeURL(state.State, oidc.Nonce(state.Nonce), oauth2.S256ChallengeOption(state.Verifier)), http.StatusFound)
}

func (a *Authenticator) callback(w http.ResponseWriter, r *http.Request) {
	user, err := a.finishLogin(r)
	a.clearCookie(w, loginCookie)
	if errors.Is(err, errNoAccess) {
		slog.Warn("login without the required group", "subject", user.Subject)
		a.fail(w, r, "noAccess")
		return
	}
	if err != nil {
		slog.Warn("login failed", "err", err)
		a.fail(w, r, "failed")
		return
	}
	a.startSession(w, r, user)
}

var errNoAccess = errors.New("missing group")

func (a *Authenticator) finishLogin(r *http.Request) (User, error) {
	cookie, err := r.Cookie(loginCookie)
	if err != nil {
		return User{}, errors.New("no login in progress")
	}
	var state loginState
	if err := a.signer.open(purposeLogin, cookie.Value, &state); err != nil {
		return User{}, err
	}
	query := r.URL.Query()
	if query.Get("state") != state.State {
		return User{}, errors.New("state mismatch")
	}
	if query.Get("code") == "" {
		return User{}, fmt.Errorf("provider returned %q", query.Get("error"))
	}
	flow, err := a.flow(r.Context())
	if err != nil {
		return User{}, err
	}
	ctx, cancel := context.WithTimeout(r.Context(), providerLimit)
	defer cancel()
	token, err := flow.Exchange(ctx, query.Get("code"), oauth2.VerifierOption(state.Verifier))
	if err != nil {
		return User{}, fmt.Errorf("exchange code: %w", err)
	}
	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok {
		return User{}, errors.New("no id token")
	}
	a.mu.Lock()
	provider := a.provider
	a.mu.Unlock()
	idToken, err := provider.Verifier(&oidc.Config{ClientID: a.cfg.OIDCClientID}).Verify(ctx, rawIDToken)
	if err != nil {
		return User{}, fmt.Errorf("verify id token: %w", err)
	}
	if idToken.Nonce != state.Nonce {
		return User{}, errors.New("nonce mismatch")
	}
	var claims struct {
		Name     string   `json:"name"`
		Username string   `json:"preferred_username"`
		Groups   []string `json:"groups"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return User{}, fmt.Errorf("read claims: %w", err)
	}
	user := User{Subject: idToken.Subject, Name: claims.Name}
	if user.Name == "" {
		user.Name = claims.Username
	}
	if !slices.Contains(claims.Groups, a.cfg.OIDCGroup) {
		return user, errNoAccess
	}
	return user, nil
}

func (a *Authenticator) link(w http.ResponseWriter, r *http.Request) {
	if !redeemLoginLink(a.cfg.DataDir, r.URL.Query().Get("token"), time.Now()) {
		a.fail(w, r, "link")
		return
	}
	slog.Info("signed in with a login link")
	a.startSession(w, r, User{Subject: "login-link", Name: "Login-Link"})
}

func (a *Authenticator) logout(w http.ResponseWriter, _ *http.Request) {
	a.clearCookie(w, sessionCookie)
	w.WriteHeader(http.StatusNoContent)
}

func (a *Authenticator) startSession(w http.ResponseWriter, r *http.Request, user User) {
	sealed, err := a.signer.seal(purposeSession, sessionTTL, user)
	if err != nil {
		slog.Error("seal session", "err", err)
		a.fail(w, r, "failed")
		return
	}
	a.setCookie(w, sessionCookie, sealed, sessionTTL)
	http.Redirect(w, r, "/", http.StatusFound)
}

func (a *Authenticator) fail(w http.ResponseWriter, r *http.Request, reason string) {
	http.Redirect(w, r, "/?loginError="+reason, http.StatusFound)
}

// flow discovers the provider once and remembers it after the first success.
func (a *Authenticator) flow(ctx context.Context) (*oauth2.Config, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.provider == nil {
		// The provider keeps this context for fetching signing keys, so it must outlive the request.
		client := &http.Client{Timeout: providerLimit}
		provider, err := oidc.NewProvider(oidc.ClientContext(context.WithoutCancel(ctx), client), a.cfg.OIDCIssuer)
		if err != nil {
			return nil, fmt.Errorf("discover %s: %w", a.cfg.OIDCIssuer, err)
		}
		a.provider = provider
	}
	return &oauth2.Config{
		ClientID:    a.cfg.OIDCClientID,
		Endpoint:    a.provider.Endpoint(),
		RedirectURL: a.cfg.PublicURL.String() + callbackPath,
		Scopes:      []string{oidc.ScopeOpenID, "profile"},
	}, nil
}

func (a *Authenticator) setCookie(w http.ResponseWriter, name, value string, ttl time.Duration) {
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: value, Path: "/", MaxAge: int(ttl.Seconds()),
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: a.cfg.PublicURL.Scheme == "https",
	})
}

func (a *Authenticator) clearCookie(w http.ResponseWriter, name string) {
	http.SetCookie(w, &http.Cookie{
		Name: name, Path: "/", MaxAge: -1,
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: a.cfg.PublicURL.Scheme == "https",
	})
}

func randomToken() string {
	data := make([]byte, 24)
	_, _ = rand.Read(data) // never fails, see crypto/rand
	return base64.RawURLEncoding.EncodeToString(data)
}
