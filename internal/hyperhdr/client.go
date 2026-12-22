// Package hyperhdr talks to HyperHDR's JSON API over a WebSocket. The only thing it ever
// writes is the LED layout.
package hyperhdr

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"

	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

const (
	tokenFile = "hyperhdr.token"
	// HyperHDR streams every captured frame as fast as it can. Fetching single frames and sharing
	// them between viewers keeps the load independent of the capture rate and the number of tabs.
	frameMaxAge  = 400 * time.Millisecond
	frameTimeout = 2 * time.Second
	callTimeout  = 5 * time.Second
	idleTimeout  = 15 * time.Second
	maxMessage   = 16 << 20
)

var (
	// ErrLogin means that HyperHDR wants the administrator password.
	ErrLogin = errors.New("HyperHDR login required")
	// ErrNoSignal means that HyperHDR answers but has no picture.
	ErrNoSignal = errors.New("no picture")
	// ErrUnreachable means that HyperHDR does not answer.
	ErrUnreachable = errors.New("HyperHDR unreachable")
	// ErrPassword means that HyperHDR rejected the password.
	ErrPassword = errors.New("wrong password")
	// ErrBlocked means that HyperHDR refuses logins after too many attempts.
	ErrBlocked = errors.New("logins are blocked")
)

var jpegMagic = []byte{0xff, 0xd8}

// Client talks to one HyperHDR.
type Client struct {
	url       string
	rpcURL    string
	tokenPath string

	mu      sync.Mutex
	conn    *websocket.Conn
	idle    *time.Timer
	tan     int
	frame   []byte
	frameAt time.Time
}

// New creates a client. It connects on first use.
func New(base *url.URL, dataDir string) *Client {
	address := *base
	address.Scheme = map[string]string{"http": "ws", "https": "wss"}[base.Scheme]
	address.Path = "/"
	return &Client{url: address.String(), rpcURL: base.JoinPath("json-rpc").String(), tokenPath: filepath.Join(dataDir, tokenFile)}
}

type reply struct {
	Command string          `json:"command"`
	Tan     int             `json:"tan"`
	Success bool            `json:"success"`
	Error   string          `json:"error"`
	Info    json.RawMessage `json:"info"`
}

// Login exchanges the password for a token and stores only the token. It tries exactly once, because
// HyperHDR blocks all logins after a few failures.
func (c *Client) Login(ctx context.Context, password string) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.close()
	ctx, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()
	if err := c.dial(ctx); err != nil {
		return err
	}
	defer c.close()
	answer, err := c.call(ctx, map[string]any{"command": "authorize", "subcommand": "login", "password": password})
	if err != nil {
		return err
	}
	var info struct {
		Token string `json:"token"`
	}
	if !answer.Success || json.Unmarshal(answer.Info, &info) != nil || info.Token == "" {
		if strings.Contains(answer.Error, "Too many") {
			return ErrBlocked
		}
		return ErrPassword
	}
	return store.WriteFileAtomic(c.tokenPath, []byte(info.Token))
}

// Frame returns the current picture as JPEG.
func (c *Client) Frame(ctx context.Context) ([]byte, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.frame != nil && time.Since(c.frameAt) < frameMaxAge {
		return c.frame, nil
	}
	ctx, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()
	if err := c.connect(ctx); err != nil {
		return nil, err
	}
	frame, err := c.fetch(ctx)
	if err != nil {
		// The stream may still be running. Closing the connection ends it in any case.
		c.close()
		return nil, err
	}
	c.frame, c.frameAt = frame, time.Now()
	c.idle.Reset(idleTimeout)
	return frame, nil
}

// fetch starts the stream, takes the first picture and stops the stream again.
func (c *Client) fetch(ctx context.Context) ([]byte, error) {
	start, err := c.send(ctx, map[string]any{"command": "ledcolors", "subcommand": "imagestream-start"})
	if err != nil {
		return nil, err
	}
	waiting, cancel := context.WithTimeout(ctx, frameTimeout)
	defer cancel()
	var frame []byte
	for frame == nil {
		kind, data, err := c.conn.Read(waiting)
		if err != nil {
			if waiting.Err() != nil && ctx.Err() == nil {
				return nil, ErrNoSignal
			}
			return nil, unreachable(err)
		}
		if kind == websocket.MessageBinary {
			if !bytes.HasPrefix(data, jpegMagic) {
				return nil, ErrNoSignal
			}
			frame = data
			continue
		}
		var answer reply
		if json.Unmarshal(data, &answer) == nil && answer.Tan == start && !answer.Success {
			return nil, ErrLogin
		}
	}
	// Waiting for the reply also skips the pictures that were already on their way.
	if _, err := c.call(ctx, map[string]any{"command": "ledcolors", "subcommand": "imagestream-stop"}); err != nil {
		return nil, err
	}
	return frame, nil
}

// connect opens an authorized connection unless there is one.
func (c *Client) connect(ctx context.Context) error {
	if c.conn != nil {
		return nil
	}
	token, err := os.ReadFile(c.tokenPath)
	if errors.Is(err, fs.ErrNotExist) {
		return ErrLogin
	}
	if err != nil {
		return fmt.Errorf("read HyperHDR token: %w", err)
	}
	if err := c.dial(ctx); err != nil {
		return err
	}
	answer, err := c.call(ctx, map[string]any{"command": "authorize", "subcommand": "login", "token": string(token)})
	if err != nil {
		c.close()
		return err
	}
	if !answer.Success {
		c.close()
		// Forget the token, so that an invalid one is not presented again and again.
		if err := os.Remove(c.tokenPath); err != nil {
			return fmt.Errorf("remove HyperHDR token: %w", err)
		}
		return ErrLogin
	}
	return nil
}

func (c *Client) open(ctx context.Context) (*websocket.Conn, error) {
	client := &http.Client{Timeout: callTimeout, Transport: exactKeyHeader{http.DefaultTransport}}
	conn, _, err := websocket.Dial(ctx, c.url, &websocket.DialOptions{HTTPClient: client})
	if err != nil {
		return nil, unreachable(err)
	}
	conn.SetReadLimit(maxMessage)
	return conn, nil
}

func (c *Client) dial(ctx context.Context) error {
	conn, err := c.open(ctx)
	if err != nil {
		return err
	}
	c.conn = conn
	c.idle = time.AfterFunc(idleTimeout, func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		// A newer connection has its own timer.
		if c.conn == conn {
			c.close()
		}
	})
	return nil
}

// exactKeyHeader spells the key header the way HyperHDR looks it up. Go would send "Sec-Websocket-Key",
// which HyperHDR does not find, so its handshake would answer to an empty key.
type exactKeyHeader struct{ next http.RoundTripper }

func (t exactKeyHeader) RoundTrip(r *http.Request) (*http.Response, error) {
	const name = "Sec-WebSocket-Key"
	r = r.Clone(r.Context())
	key := r.Header.Get(name)
	r.Header.Del(name)
	r.Header[name] = []string{key}
	return t.next.RoundTrip(r)
}

func (c *Client) close() {
	if c.conn == nil {
		return
	}
	c.idle.Stop()
	_ = c.conn.CloseNow()
	c.conn = nil
	c.frame = nil
}

func (c *Client) send(ctx context.Context, message map[string]any) (int, error) {
	c.tan++
	message["tan"] = c.tan
	data, err := json.Marshal(message)
	if err != nil {
		return 0, err
	}
	if err := c.conn.Write(ctx, websocket.MessageText, data); err != nil {
		return 0, unreachable(err)
	}
	return c.tan, nil
}

// call sends a message and waits for its reply. Everything else that arrives is skipped.
func (c *Client) call(ctx context.Context, message map[string]any) (reply, error) {
	tan, err := c.send(ctx, message)
	if err != nil {
		return reply{}, err
	}
	for {
		kind, data, err := c.conn.Read(ctx)
		if err != nil {
			return reply{}, unreachable(err)
		}
		var answer reply
		if kind == websocket.MessageText && json.Unmarshal(data, &answer) == nil && answer.Tan == tan {
			return answer, nil
		}
	}
}

func unreachable(err error) error { return fmt.Errorf("%w: %w", ErrUnreachable, err) }
