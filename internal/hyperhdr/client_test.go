package hyperhdr

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
)

const (
	password = "correct-password"
	token    = "a-user-token-that-is-longer-than-36-characters"
)

// fakeHyperHDR behaves like version 22: a login grants access to the stream, which then sends without pause.
type fakeHyperHDR struct {
	signal      atomic.Bool
	streaming   atomic.Int32
	connections atomic.Int32
	attempts    atomic.Int32
	refuse      atomic.Bool
	resets      atomic.Bool
	mu          sync.Mutex
	config      map[string]json.RawMessage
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
	f.connections.Add(1)
	defer f.connections.Add(-1)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	admin := false
	stop := func() {}
	defer func() { stop() }()
	for {
		_, data, err := conn.Read(ctx)
		if err != nil {
			return
		}
		var m struct {
			Subcommand, Password, Token string
			Tan                         int
			Config                      map[string]json.RawMessage
		}
		_ = json.Unmarshal(data, &m)
		answer := map[string]any{"tan": m.Tan, "success": true}
		switch m.Subcommand {
		case "login":
			f.attempts.Add(1)
			admin = m.Password == password || m.Token == token
			answer["success"] = admin
			if m.Password == "blocked-password" {
				answer["error"] = "Too many login attempts detected. Please restart HyperHDR."
			}
			answer["info"] = map[string]string{"token": token}
		case "imagestream-start":
			answer["success"] = admin
			if admin && f.signal.Load() {
				streamCtx, end := context.WithCancel(ctx)
				done := make(chan struct{})
				f.streaming.Add(1)
				go func() {
					defer close(done)
					defer f.streaming.Add(-1)
					for streamCtx.Err() == nil {
						_ = conn.Write(ctx, websocket.MessageBinary, append([]byte{0xff, 0xd8}, "picture"...))
						time.Sleep(time.Millisecond)
					}
				}()
				stop = func() { end(); <-done }
			}
		case "ledstream-start":
			for _, colors := range []string{"[1,2,3]", "[1,2,3]", "[4,5,6]"} {
				message := `{"command":"ledcolors-ledstream-update","success":true,"result":{"leds":` + colors + `}}`
				_ = conn.Write(ctx, websocket.MessageText, []byte(message))
			}
		case "imagestream-stop":
			stop()
		case "getconfig":
			answer["success"] = admin
			f.mu.Lock()
			answer["info"] = maps.Clone(f.config)
			f.mu.Unlock()
		case "setconfig":
			answer["success"] = admin && !f.refuse.Load()
			if answer["success"] == true {
				f.mu.Lock()
				f.config = m.Config
				if f.resets.Load() {
					f.config["device"] = json.RawMessage(`{"type":"file"}`)
				}
				f.mu.Unlock()
			}
		}
		body, _ := json.Marshal(answer)
		if conn.Write(ctx, websocket.MessageText, body) != nil {
			return
		}
	}
}

func start(t *testing.T) (*fakeHyperHDR, *Client) {
	t.Helper()
	fake := &fakeHyperHDR{config: map[string]json.RawMessage{
		"leds":           json.RawMessage(`[{"hmin":0,"hmax":1,"vmin":0,"vmax":0.08,"group":0,"name":"old"}]`),
		"device":         json.RawMessage(`{"type":"wled","brightness":1.0}`),
		"videoDetection": json.RawMessage(`{}`),
	}}
	fake.signal.Store(true)
	server := httptest.NewServer(fake)
	t.Cleanup(server.Close)
	base, _ := url.Parse(server.URL)
	return fake, New(base, t.TempDir())
}

func TestFrameNeedsLogin(t *testing.T) {
	fake, client := start(t)
	if _, err := client.Frame(t.Context()); !errors.Is(err, ErrLogin) {
		t.Fatalf("expected ErrLogin, got %v", err)
	}
	if fake.attempts.Load() != 0 {
		t.Fatal("tried to log in without a token")
	}
}

func TestLoginStoresOnlyTheToken(t *testing.T) {
	_, client := start(t)
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(client.tokenPath)
	if string(data) != token {
		t.Fatalf("stored %q", data)
	}
	if info, _ := os.Stat(client.tokenPath); info.Mode().Perm() != 0o600 {
		t.Fatalf("token file has mode %v", info.Mode())
	}
}

func TestWrongPasswordIsTriedOnce(t *testing.T) {
	fake, client := start(t)
	if err := client.Login(t.Context(), "wrong-password"); !errors.Is(err, ErrPassword) {
		t.Fatalf("expected ErrPassword, got %v", err)
	}
	if fake.attempts.Load() != 1 {
		t.Fatalf("%d attempts", fake.attempts.Load())
	}
	if err := client.Login(t.Context(), "blocked-password"); !errors.Is(err, ErrBlocked) {
		t.Fatalf("expected ErrBlocked, got %v", err)
	}
}

func TestFrameStopsTheStreamAndReusesTheConnection(t *testing.T) {
	fake, client := start(t)
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		client.frameAt = time.Time{}
		frame, err := client.Frame(t.Context())
		if err != nil || !bytes.HasSuffix(frame, []byte("picture")) {
			t.Fatalf("frame %q, %v", frame, err)
		}
		if fake.streaming.Load() != 0 {
			t.Fatal("the stream keeps running")
		}
	}
	if fake.attempts.Load() != 2 {
		t.Fatalf("%d logins, expected the password and one token", fake.attempts.Load())
	}
}

func TestFrameWithoutSignal(t *testing.T) {
	fake, client := start(t)
	if err := client.Login(t.Context(), password); err != nil {
		t.Fatal(err)
	}
	fake.signal.Store(false)
	if _, err := client.Frame(t.Context()); !errors.Is(err, ErrNoSignal) {
		t.Fatalf("expected ErrNoSignal, got %v", err)
	}
	fake.signal.Store(true)
	if _, err := client.Frame(t.Context()); err != nil {
		t.Fatalf("no recovery: %v", err)
	}
}

func TestInvalidTokenIsForgotten(t *testing.T) {
	fake, client := start(t)
	if err := os.WriteFile(client.tokenPath, []byte(strings.Repeat("x", 40)), 0o600); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		if _, err := client.Frame(t.Context()); !errors.Is(err, ErrLogin) {
			t.Fatalf("expected ErrLogin, got %v", err)
		}
	}
	if fake.attempts.Load() != 1 {
		t.Fatalf("presented the invalid token %d times", fake.attempts.Load())
	}
}

func TestUnreachable(t *testing.T) {
	base, _ := url.Parse("http://127.0.0.1:1")
	if err := New(base, t.TempDir()).Login(t.Context(), password); !errors.Is(err, ErrUnreachable) {
		t.Fatalf("expected ErrUnreachable, got %v", err)
	}
}

func TestHandshakeSpellsTheKeyHeaderLikeHyperHDR(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = listener.Close() }()
	request := make(chan string, 1)
	go func() {
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer func() { _ = conn.Close() }()
		buffer := make([]byte, 4096)
		n, _ := conn.Read(buffer)
		request <- string(buffer[:n])
	}()
	base, _ := url.Parse("http://" + listener.Addr().String())
	_ = New(base, t.TempDir()).Login(t.Context(), password)
	if got := <-request; !strings.Contains(got, "\r\nSec-WebSocket-Key: ") {
		t.Fatalf("HyperHDR would not find the key in:\n%s", got)
	}
}
