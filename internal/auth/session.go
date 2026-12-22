package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

const (
	keyFile = "session.key"
	keySize = 32
)

var errInvalidToken = errors.New("invalid or expired token")

// signer produces tamper-proof values with an expiry. Purpose separates the kinds of tokens.
type signer struct {
	key []byte
	now func() time.Time
}

type envelope struct {
	Purpose string          `json:"p"`
	Expires int64           `json:"e"`
	Payload json.RawMessage `json:"d"`
}

func newSigner(dataDir string) (*signer, error) {
	path := filepath.Join(dataDir, keyFile)
	key, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		key = make([]byte, keySize)
		if _, err := rand.Read(key); err != nil {
			return nil, fmt.Errorf("create session key: %w", err)
		}
		if err := store.WriteFileAtomic(path, key); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, fmt.Errorf("read session key: %w", err)
	}
	if len(key) != keySize {
		return nil, fmt.Errorf("%s is damaged, delete it to create a new one", path)
	}
	return &signer{key: key, now: time.Now}, nil
}

func (s *signer) seal(purpose string, ttl time.Duration, payload any) (string, error) {
	data, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	body, err := json.Marshal(envelope{Purpose: purpose, Expires: s.now().Add(ttl).Unix(), Payload: data})
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(body)
	return encoded + "." + base64.RawURLEncoding.EncodeToString(s.mac(encoded)), nil
}

func (s *signer) open(purpose, token string, payload any) error {
	encoded, signature, ok := strings.Cut(token, ".")
	if !ok {
		return errInvalidToken
	}
	mac, err := base64.RawURLEncoding.DecodeString(signature)
	if err != nil || !hmac.Equal(mac, s.mac(encoded)) {
		return errInvalidToken
	}
	body, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return errInvalidToken
	}
	var sealed envelope
	if err := json.Unmarshal(body, &sealed); err != nil || sealed.Purpose != purpose || s.now().Unix() >= sealed.Expires {
		return errInvalidToken
	}
	return json.Unmarshal(sealed.Payload, payload)
}

func (s *signer) mac(value string) []byte {
	hash := hmac.New(sha256.New, s.key)
	hash.Write([]byte(value))
	return hash.Sum(nil)
}
