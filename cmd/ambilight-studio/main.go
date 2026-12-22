// Command ambilight-studio serves the Ambilight Layout Studio.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/Janne6565/ambilight-layout-studio/internal/auth"
	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
	"github.com/Janne6565/ambilight-layout-studio/internal/config"
	"github.com/Janne6565/ambilight-layout-studio/internal/httpapi"
	"github.com/Janne6565/ambilight-layout-studio/internal/hyperhdr"
	"github.com/Janne6565/ambilight-layout-studio/internal/store"
	"github.com/Janne6565/ambilight-layout-studio/internal/wled"
	"github.com/Janne6565/ambilight-layout-studio/web"
)

// version is set at build time.
var version = "dev"

func main() {
	command := "serve"
	if len(os.Args) > 1 {
		command = os.Args[1]
	}
	var err error
	switch command {
	case "serve":
		err = serve()
	case "login-link":
		err = loginLink()
	case "version":
		fmt.Println(version)
	default:
		err = fmt.Errorf("unknown command %q, use serve, login-link or version", command)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func serve() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	storage, err := store.Open(cfg.DataDir)
	if err != nil {
		return err
	}
	backups := filepath.Join(cfg.DataDir, "backups")
	hyperhdrBackups, err := backup.Open(backups)
	if err != nil {
		return err
	}
	webhookBackups, err := backup.Open(filepath.Join(backups, "webhook"))
	if err != nil {
		return err
	}
	wledBackups, err := backup.Open(filepath.Join(backups, "wled"))
	if err != nil {
		return err
	}
	authenticator, err := auth.New(cfg)
	if err != nil {
		return err
	}
	assets, err := web.Assets()
	if err != nil {
		return err
	}
	api := httpapi.New(httpapi.Services{
		Store:           storage,
		Auth:            authenticator,
		HyperHDR:        hyperhdr.New(cfg.HyperHDRURL, cfg.DataDir),
		HyperHDRBackups: hyperhdrBackups,
		WebhookBackups:  webhookBackups,
		WLED:            wled.New(cfg.WLEDURL),
		WLEDBackups:     wledBackups,
		Assets:          assets,
		Version:         version,
	})
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	server := &http.Server{
		Addr:              cfg.Addr,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       2 * time.Minute,
		// Ends open colour streams, which would otherwise hold up a restart.
		BaseContext: func(net.Listener) context.Context { return ctx },
	}

	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	slog.Info("listening", "addr", cfg.Addr, "url", cfg.PublicURL.String(), "auth", cfg.AuthMode, "version", version)

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdown); err != nil && !errors.Is(err, context.DeadlineExceeded) {
		return err
	}
	return nil
}

func loginLink() error {
	dataDir, err := config.DataDir()
	if err != nil {
		return err
	}
	publicURL, err := config.PublicURL()
	if err != nil {
		return err
	}
	link, err := auth.CreateLoginLink(dataDir, publicURL)
	if err != nil {
		return err
	}
	fmt.Println(link)
	fmt.Println("Der Link gilt 10 Minuten und nur einmal.")
	return nil
}
