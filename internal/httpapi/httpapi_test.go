package httpapi

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/go-jose/go-jose/v4"

	"github.com/Janne6565/ambilight-layout-studio/internal/auth"
	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
	"github.com/Janne6565/ambilight-layout-studio/internal/config"
	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
	"github.com/Janne6565/ambilight-layout-studio/internal/store"
	"github.com/Janne6565/ambilight-layout-studio/internal/wled"
)

const (
	clientID = "ambilight-studio"
	group    = "ambilight-studio-users"
)

// fakeProvider is a minimal OpenID Connect provider that approves every login.
type fakeProvider struct {
	*httptest.Server
	key       *rsa.PrivateKey
	groups    []string
	challenge string
	nonce     string
}

func newProvider(t *testing.T, groups ...string) *fakeProvider {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	provider := &fakeProvider{key: key, groups: groups}
	mux := http.NewServeMux()
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"issuer": provider.URL, "authorization_endpoint": provider.URL + "/authorize",
			"token_endpoint": provider.URL + "/token", "jwks_uri": provider.URL + "/keys",
			"id_token_signing_alg_values_supported": []string{"RS256"},
		})
	})
	mux.HandleFunc("/keys", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: key.Public(), KeyID: "k", Algorithm: "RS256", Use: "sig"}}})
	})
	mux.HandleFunc("/authorize", func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		provider.challenge, provider.nonce = query.Get("code_challenge"), query.Get("nonce")
		http.Redirect(w, r, query.Get("redirect_uri")+"?code=abc&state="+url.QueryEscape(query.Get("state")), http.StatusFound)
	})
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) {
		sum := sha256.Sum256([]byte(r.FormValue("code_verifier")))
		if base64.RawURLEncoding.EncodeToString(sum[:]) != provider.challenge {
			http.Error(w, "bad verifier", http.StatusBadRequest)
			return
		}
		signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: jose.JSONWebKey{Key: key, KeyID: "k"}}, nil)
		if err != nil {
			t.Error(err)
			return
		}
		claims, _ := json.Marshal(map[string]any{
			"iss": provider.URL, "aud": clientID, "sub": "u1", "name": "Test", "nonce": provider.nonce,
			"exp": time.Now().Add(time.Hour).Unix(), "iat": time.Now().Unix(), "groups": provider.groups,
		})
		signed, _ := signer.Sign(claims)
		token, _ := signed.CompactSerialize()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "x", "token_type": "Bearer", "id_token": token})
	})
	provider.Server = httptest.NewServer(mux)
	t.Cleanup(provider.Close)
	return provider
}

type studio struct {
	*httptest.Server
	client  *http.Client
	dataDir string
	url     *url.URL
}

func newStudio(t *testing.T, issuer string) *studio {
	t.Helper()
	server := httptest.NewUnstartedServer(nil)
	publicURL, err := url.Parse("http://" + server.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	dataDir := t.TempDir()
	storage, err := store.Open(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	backups, err := backup.Open(filepath.Join(dataDir, "backups"))
	if err != nil {
		t.Fatal(err)
	}
	authenticator, err := auth.New(config.Config{AuthMode: config.AuthOIDC, PublicURL: publicURL, DataDir: dataDir, OIDCIssuer: issuer, OIDCClientID: clientID, OIDCGroup: group})
	if err != nil {
		t.Fatal(err)
	}
	assets := fstest.MapFS{"index.html": {Data: []byte("app")}, "assets/a.js": {Data: []byte("js")}}
	server.Config.Handler = New(Services{
		Store: storage, Auth: authenticator, HyperHDR: hyperhdr.New(publicURL, dataDir), HyperHDRBackups: backups, WebhookBackups: backups,
		WLED: wled.New(publicURL), WLEDBackups: backups, Assets: assets, Version: "test",
	}).Handler()
	server.Start()
	t.Cleanup(server.Close)
	jar, _ := cookiejar.New(nil)
	return &studio{Server: server, client: &http.Client{Jar: jar}, dataDir: dataDir, url: publicURL}
}

func (s *studio) get(t *testing.T, path string) (*http.Response, string) {
	t.Helper()
	response, err := s.client.Get(s.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	body, _ := io.ReadAll(response.Body)
	return response, string(body)
}

func (s *studio) put(t *testing.T, body, origin string) int {
	t.Helper()
	request, _ := http.NewRequest(http.MethodPut, s.URL+"/api/workspace", strings.NewReader(body))
	if origin != "" {
		request.Header.Set("Origin", origin)
	}
	response, err := s.client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	return response.StatusCode
}

func TestLogin(t *testing.T) {
	studio := newStudio(t, newProvider(t, group).URL)
	if response, _ := studio.get(t, "/api/workspace"); response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 before the login, got %d", response.StatusCode)
	}
	if response, _ := studio.get(t, "/auth/login"); response.Request.URL.RawQuery != "" {
		t.Fatalf("login ended at %s", response.Request.URL)
	}
	if response, _ := studio.get(t, "/api/workspace"); response.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 after the login, got %d", response.StatusCode)
	}
}

func TestLoginNeedsTheGroup(t *testing.T) {
	studio := newStudio(t, newProvider(t, "somebody-else").URL)
	if response, _ := studio.get(t, "/auth/login"); response.Request.URL.Query().Get("loginError") != "noAccess" {
		t.Fatalf("login ended at %s", response.Request.URL)
	}
	if response, _ := studio.get(t, "/api/workspace"); response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", response.StatusCode)
	}
}

func TestCallbackRejectsForeignState(t *testing.T) {
	studio := newStudio(t, newProvider(t, group).URL)
	if response, _ := studio.get(t, "/auth/callback?code=abc&state=x"); response.Request.URL.Query().Get("loginError") != "failed" {
		t.Fatalf("callback ended at %s", response.Request.URL)
	}
}

func TestLoginLinkWorksOnceWithoutProvider(t *testing.T) {
	studio := newStudio(t, "http://127.0.0.1:1")
	if response, _ := studio.get(t, "/auth/login"); response.Request.URL.Query().Get("loginError") != "unavailable" {
		t.Fatalf("login ended at %s", response.Request.URL)
	}
	link, err := auth.CreateLoginLink(studio.dataDir, studio.url)
	if err != nil {
		t.Fatal(err)
	}
	path := strings.TrimPrefix(link, studio.URL)
	studio.get(t, path)
	if response, _ := studio.get(t, "/api/workspace"); response.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", response.StatusCode)
	}
	if response, _ := studio.get(t, path); response.Request.URL.Query().Get("loginError") != "link" {
		t.Fatal("the login link worked twice")
	}
}

func TestWritesNeedTheOwnOrigin(t *testing.T) {
	studio := newStudio(t, newProvider(t, group).URL)
	studio.get(t, "/auth/login")
	if status := studio.put(t, "{}", "http://raspberrypi.local:8123"); status != http.StatusForbidden {
		t.Fatalf("expected 403 for a foreign origin, got %d", status)
	}
	if status := studio.put(t, "{}", studio.URL); status != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for an empty workspace, got %d", status)
	}
	if status := studio.put(t, `{"nope":1}`, studio.URL); status != http.StatusBadRequest {
		t.Fatalf("expected 400 for an unknown field, got %d", status)
	}
}

func TestLivePictureNeedsBothLogins(t *testing.T) {
	studio := newStudio(t, newProvider(t, group).URL)
	if response, _ := studio.get(t, "/api/hyperhdr/frame"); response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 before the login, got %d", response.StatusCode)
	}
	studio.get(t, "/auth/login")
	if response, body := studio.get(t, "/api/hyperhdr/frame"); response.StatusCode != http.StatusConflict || !strings.Contains(body, `"login"`) {
		t.Fatalf("expected 409, got %d %s", response.StatusCode, body)
	}
}

func TestChangingDevicesIsGuarded(t *testing.T) {
	studio := newStudio(t, newProvider(t, group).URL)
	send := func(method, path, body, origin string) int {
		request, _ := http.NewRequest(method, studio.URL+path, strings.NewReader(body))
		if origin != "" {
			request.Header.Set("Origin", origin)
		}
		response, err := studio.client.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		_ = response.Body.Close()
		return response.StatusCode
	}
	const layout, good = "/api/hyperhdr/layout", `{"leds":[{"hmin":0,"hmax":1,"vmin":0,"vmax":1,"group":0}],"previous":""}`
	if status := send(http.MethodPut, layout, good, ""); status != http.StatusUnauthorized {
		t.Fatalf("without a login: %d", status)
	}
	const outputs = "/api/wled/outputs"
	if status := send(http.MethodPut, outputs, `{}`, ""); status != http.StatusUnauthorized {
		t.Fatalf("without a login: %d", status)
	}
	studio.get(t, "/auth/login")
	for _, test := range []struct {
		method, path, body, origin string
		status                     int
	}{
		{http.MethodPut, layout, good, "http://evil.example", http.StatusForbidden},
		{http.MethodPut, layout, `{"leds":[{"hmin":0,"hmax":2,"vmin":0,"vmax":1,"group":0}]}`, "", http.StatusUnprocessableEntity},
		{http.MethodPut, layout, good, "", http.StatusConflict},
		{http.MethodPost, "/api/hyperhdr/backups/20260101T000000.000000/restore", `{}`, "", http.StatusNotFound},
		{http.MethodPut, outputs, `{"outputs":[{"gpio":16,"count":1,"reversed":false}]}`, "http://evil.example", http.StatusForbidden},
		{http.MethodPut, outputs, `{"outputs":[{"gpio":16,"count":0,"reversed":false}]}`, "", http.StatusUnprocessableEntity},
		{http.MethodPost, "/api/wled/backups/20260101T000000.000000/restore", `{}`, "", http.StatusNotFound},
	} {
		if status := send(test.method, test.path, test.body, test.origin); status != test.status {
			t.Errorf("%s %s %s: got %d, want %d", test.method, test.path, test.body, status, test.status)
		}
	}
}

func TestAppFallback(t *testing.T) {
	studio := newStudio(t, "http://127.0.0.1:1")
	if _, body := studio.get(t, "/aufbau"); body != "app" {
		t.Fatalf("expected the app, got %q", body)
	}
	if response, _ := studio.get(t, "/assets/missing.js"); response.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", response.StatusCode)
	}
	if response, _ := studio.get(t, "/api/nope"); response.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", response.StatusCode)
	}
}
