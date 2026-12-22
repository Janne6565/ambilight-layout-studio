package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/coder/websocket"

	"github.com/Janne6565/ambilight-layout-studio/internal/auth"
	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
	"github.com/Janne6565/ambilight-layout-studio/internal/config"
	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
	"github.com/Janne6565/ambilight-layout-studio/internal/store"
	"github.com/Janne6565/ambilight-layout-studio/internal/wled"
)

// fakeHyperHDR stores a configuration and counts how often it is written.
type fakeHyperHDR struct {
	mu     sync.Mutex
	config map[string]json.RawMessage
	writes int
}

func (f *fakeHyperHDR) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodPost {
		f.mu.Lock()
		defer f.mu.Unlock()
		_ = json.NewEncoder(w).Encode(map[string]any{"success": true, "info": map[string]any{"leds": f.config["leds"]}})
		return
	}
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	for {
		_, data, err := conn.Read(r.Context())
		if err != nil {
			return
		}
		var message struct {
			Subcommand string
			Tan        int
			Config     map[string]json.RawMessage
		}
		_ = json.Unmarshal(data, &message)
		f.mu.Lock()
		if message.Subcommand == "setconfig" {
			f.config = message.Config
			f.writes++
		}
		answer, _ := json.Marshal(map[string]any{"tan": message.Tan, "success": true, "info": f.config})
		f.mu.Unlock()
		if conn.Write(r.Context(), websocket.MessageText, answer) != nil {
			return
		}
	}
}

func (f *fakeHyperHDR) writeCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.writes
}

const setups = `"setups":[
	{"id":"s","name":"S","screen":{"width":100,"height":50,"ratio":"free"},"segments":[],"outputs":[],"updatedAt":"2026-12-22T00:00:00Z"},
	{"id":"t","name":"T","screen":{"width":100,"height":50,"ratio":"free"},"segments":[],"outputs":[],"updatedAt":"2026-12-22T00:00:00Z"}]`

func layoutJSON(id, setup string) string {
	return `{"id":"` + id + `","setupId":"` + setup + `","name":"` + id + `","sampling":{},"overhangOff":false,"imported":{},"manual":{},"updatedAt":"2026-12-22T00:00:00Z"}`
}

func TestWebhook(t *testing.T) {
	fake := &fakeHyperHDR{config: map[string]json.RawMessage{"leds": json.RawMessage(`[{"hmin":0,"hmax":0.5,"vmin":0,"vmax":1,"group":0}]`)}}
	device := httptest.NewServer(fake)
	defer device.Close()
	deviceURL, _ := url.Parse(device.URL)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "hyperhdr.token"), []byte("token"), 0o600); err != nil {
		t.Fatal(err)
	}
	storage, err := store.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	visible, _ := backup.Open(filepath.Join(dir, "backups"))
	switched, _ := backup.Open(filepath.Join(dir, "backups", "webhook"))
	authenticator, err := auth.New(config.Config{AuthMode: config.AuthNone, PublicURL: deviceURL, DataDir: dir})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(New(Services{
		Store: storage, Auth: authenticator, HyperHDR: hyperhdr.New(deviceURL, dir), HyperHDRBackups: visible,
		WebhookBackups: switched, WLED: wled.New(nil), WLEDBackups: visible,
	}).Handler())
	defer server.Close()
	call := func(method, path, body string) (int, string) {
		t.Helper()
		request, _ := http.NewRequest(method, server.URL+path, strings.NewReader(body))
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = response.Body.Close() }()
		var answer json.RawMessage
		_ = json.NewDecoder(response.Body).Decode(&answer)
		return response.StatusCode, string(answer)
	}

	precise, vibe, foreign := strings.Repeat("a", 64), strings.Repeat("b", 64), strings.Repeat("c", 64)
	zone := func(vmin string) string { return `[{"hmin":0,"hmax":1,"vmin":` + vmin + `,"vmax":1}]` }
	workspace := `{"schema":1,"version":0,"currentSetupId":"s","activeLayoutId":null,"wledCount":null,` + setups + `,
		"layouts":[` + layoutJSON("precise", "s") + `,` + layoutJSON("vibe", "s") + `,` + layoutJSON("foreign", "t") + `],
		"webhooks":{"precise":"` + precise + `","vibe":"` + vibe + `","foreign":"` + foreign + `"},
		"compiled":{"precise":` + zone("0.9") + `,"vibe":` + zone("0.5") + `,"foreign":` + zone("0.1") + `}}`
	if status, body := call(http.MethodPut, "/api/workspace", workspace); status != http.StatusOK || strings.Contains(body, "compiled") {
		t.Fatalf("save: %d %s", status, body)
	}
	without := strings.Replace(workspace, `"compiled":{"precise":`+zone("0.9")+`,`, `"compiled":{`, 1)
	if status, _ := call(http.MethodPut, "/api/workspace", without); status != http.StatusUnprocessableEntity {
		t.Fatalf("a webhook without zones was accepted: %d", status)
	}

	for _, step := range []struct {
		name, method, token string
		status              int
		answer              string
		writes              int
	}{
		{"first call", http.MethodPost, precise, 200, `{"layout":"precise","changed":true}`, 1},
		{"repeated", http.MethodPost, precise, 200, `{"layout":"precise","changed":false}`, 1},
		{"other layout", http.MethodPost, vibe, 200, `{"layout":"vibe","changed":true}`, 2},
		{"unknown token", http.MethodPost, strings.Repeat("d", 64), 404, "", 2},
		{"other setup", http.MethodPost, foreign, 409, "", 2},
		{"opened in a browser", http.MethodGet, precise, 405, "", 2},
	} {
		status, body := call(step.method, "/hook/"+step.token, "")
		if status != step.status || (step.answer != "" && body != step.answer) || fake.writeCount() != step.writes {
			t.Errorf("%s: %d %s, %d writes", step.name, status, body, fake.writeCount())
		}
	}
	// The unknown layout from before is a visible backup, the switch between two known ones is not.
	first, _ := visible.List()
	second, _ := switched.List()
	if len(first) != 1 || len(second) != 1 || second[0].Name != "precise" {
		t.Errorf("backups: %v and %v", first, second)
	}
}
