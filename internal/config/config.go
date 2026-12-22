// Package config reads the service configuration from the environment.
package config

import (
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// AuthMode selects how requests are authenticated.
type AuthMode string

const (
	// AuthOIDC signs users in through an OpenID Connect provider.
	AuthOIDC AuthMode = "oidc"
	// AuthNone disables authentication. Only accepted on a loopback address.
	AuthNone AuthMode = "none"
)

// Config is the complete service configuration.
type Config struct {
	Addr        string
	PublicURL   *url.URL
	DataDir     string
	HyperHDRURL *url.URL
	// WLEDURL is nil if there is no address.
	WLEDURL      *url.URL
	AuthMode     AuthMode
	OIDCIssuer   string
	OIDCClientID string
	OIDCGroup    string
}

// Load reads and validates the configuration.
func Load() (Config, error) {
	dataDir, err := DataDir()
	if err != nil {
		return Config{}, err
	}
	cfg := Config{
		Addr:         env("STUDIO_ADDR", ":8097"),
		DataDir:      dataDir,
		AuthMode:     AuthMode(env("STUDIO_AUTH_MODE", string(AuthOIDC))),
		OIDCIssuer:   env("STUDIO_OIDC_ISSUER", ""),
		OIDCClientID: env("STUDIO_OIDC_CLIENT_ID", "ambilight-studio"),
		OIDCGroup:    env("STUDIO_OIDC_GROUP", "ambilight-studio-users"),
	}
	cfg.HyperHDRURL, err = readURL("STUDIO_HYPERHDR_URL", "http://127.0.0.1:8090")
	if err != nil {
		return Config{}, err
	}
	if env("STUDIO_WLED_URL", "") != "" {
		if cfg.WLEDURL, err = readURL("STUDIO_WLED_URL", ""); err != nil {
			return Config{}, err
		}
	}
	cfg.PublicURL, err = PublicURL()
	if err != nil {
		return Config{}, err
	}

	switch cfg.AuthMode {
	case AuthOIDC:
		if cfg.OIDCIssuer == "" {
			return Config{}, errors.New("STUDIO_OIDC_ISSUER is required when STUDIO_AUTH_MODE=oidc")
		}
	case AuthNone:
		if !isLoopback(cfg.Addr) {
			return Config{}, errors.New("STUDIO_AUTH_MODE=none is only allowed on a loopback STUDIO_ADDR such as 127.0.0.1:8097")
		}
	default:
		return Config{}, fmt.Errorf("unknown STUDIO_AUTH_MODE %q", cfg.AuthMode)
	}
	return cfg, nil
}

// DataDir returns the directory that holds all state.
func DataDir() (string, error) {
	if dir := os.Getenv("STUDIO_DATA_DIR"); dir != "" {
		return dir, nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("resolve data directory: %w", err)
	}
	return filepath.Join(home, ".local", "share", "ambilight-studio"), nil
}

// PublicURL returns the address people open in the browser.
func PublicURL() (*url.URL, error) { return readURL("STUDIO_PUBLIC_URL", "http://localhost:8097") }

func readURL(key, fallback string) (*url.URL, error) {
	raw := env(key, fallback)
	parsed, err := url.Parse(strings.TrimRight(raw, "/"))
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Path != "" {
		return nil, fmt.Errorf("%s %q must look like http://host:port", key, raw)
	}
	return parsed, nil
}

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func isLoopback(addr string) bool {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return false
	}
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
