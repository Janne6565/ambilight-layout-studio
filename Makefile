VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
LDFLAGS := -s -w -X main.version=$(VERSION)

.PHONY: web build pi test dev

web:
	cd web && bun install --frozen-lockfile && bun run build

build: web
	CGO_ENABLED=0 go build -trimpath -ldflags="$(LDFLAGS)" -o bin/ambilight-studio ./cmd/ambilight-studio

# Binary for a 64-bit Raspberry Pi
pi: web
	CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="$(LDFLAGS)" -o bin/ambilight-studio-linux-arm64 ./cmd/ambilight-studio

test:
	go vet ./...
	go test -race ./...
	cd web && bun run lint && bun run typecheck && bun run test

# Backend for `cd web && bun run dev`, without login and only on this machine
dev:
	STUDIO_AUTH_MODE=none STUDIO_ADDR=127.0.0.1:8097 STUDIO_DATA_DIR=data go run ./cmd/ambilight-studio
