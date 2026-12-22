package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"time"

	"github.com/Janne6565/ambilight-layout-studio/internal/store"
)

const (
	loginLinkFile = "login-link.json"
	loginLinkTTL  = 10 * time.Minute
)

type loginLink struct {
	Hash    string    `json:"hash"`
	Expires time.Time `json:"expires"`
}

// CreateLoginLink writes a one-time login for the case that the identity provider is unreachable.
// Whoever can write to the data directory already controls the service, so this grants nothing new.
func CreateLoginLink(dataDir string, publicURL *url.URL) (string, error) {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", fmt.Errorf("create login link: %w", err)
	}
	token := base64.RawURLEncoding.EncodeToString(secret)
	data, err := json.Marshal(loginLink{Hash: hashToken(token), Expires: time.Now().Add(loginLinkTTL)})
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return "", fmt.Errorf("create data directory: %w", err)
	}
	if err := store.WriteFileAtomic(filepath.Join(dataDir, loginLinkFile), data); err != nil {
		return "", err
	}
	return publicURL.String() + "/auth/link?token=" + token, nil
}

// redeemLoginLink accepts a token at most once.
func redeemLoginLink(dataDir, token string, now time.Time) bool {
	path := filepath.Join(dataDir, loginLinkFile)
	data, err := os.ReadFile(path)
	if err != nil {
		return false
	}
	var link loginLink
	if json.Unmarshal(data, &link) != nil {
		return false
	}
	if subtle.ConstantTimeCompare([]byte(link.Hash), []byte(hashToken(token))) != 1 {
		return false
	}
	// Removing the file is what redeems the token, so of two parallel requests only one wins.
	return os.Remove(path) == nil && now.Before(link.Expires)
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
