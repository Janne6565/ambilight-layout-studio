package hyperhdr

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/coder/websocket"
)

const (
	colorInterval = 100 * time.Millisecond
	// HyperHDR repeats the colours in every interval, so silence means that it is gone.
	colorTimeout = 5 * time.Second
)

// Colors calls send with the LED colours, a flat list of red, green and blue values, whenever they change.
// It runs until ctx ends or something fails, on a connection of its own, so that it never blocks a layout
// change. HyperHDR sends these colours to local clients without a login.
func (c *Client) Colors(ctx context.Context, send func(colors json.RawMessage) error) error {
	conn, err := c.open(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = conn.CloseNow() }()
	start := fmt.Sprintf(`{"command":"ledcolors","subcommand":"ledstream-start","interval":%d,"tan":1}`, colorInterval.Milliseconds())
	if err := conn.Write(ctx, websocket.MessageText, []byte(start)); err != nil {
		return unreachable(err)
	}
	var last json.RawMessage
	for {
		message, err := readColors(ctx, conn)
		if err != nil {
			return err
		}
		if message == nil || bytes.Equal(message, last) {
			continue
		}
		if err := send(message); err != nil {
			return err
		}
		last = message
	}
}

// readColors returns nil for messages without colours.
func readColors(ctx context.Context, conn *websocket.Conn) (json.RawMessage, error) {
	ctx, cancel := context.WithTimeout(ctx, colorTimeout)
	defer cancel()
	_, data, err := conn.Read(ctx)
	if err != nil {
		return nil, unreachable(err)
	}
	var message struct {
		Success bool `json:"success"`
		Result  struct {
			LEDs json.RawMessage `json:"leds"`
		} `json:"result"`
	}
	if err := json.Unmarshal(data, &message); err != nil {
		return nil, unreachable(err)
	}
	if !message.Success {
		return nil, ErrLogin
	}
	return message.Result.LEDs, nil
}
