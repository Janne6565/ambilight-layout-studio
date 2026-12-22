#!/usr/bin/env bash
# Installs or updates the Ambilight Layout Studio for the current user.
#   install.sh            latest release
#   install.sh v1.2.3     a certain release
#   install.sh ./binary   a local build
# If the new version does not answer, the previous one is put back.
set -euo pipefail

REPO="Janne6565/ambilight-layout-studio"
NAME="ambilight-studio"
ASSET="$NAME-linux-arm64"
BIN="$HOME/.local/bin/$NAME"
CONFIG="$HOME/.config/ambilight-studio/env"
UNIT="$HOME/.config/systemd/user/$NAME.service"
TARGET="${1:-latest}"

[ "$(id -u)" -ne 0 ] || { echo "Please run this as the normal user, not as root." >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [ -f "$TARGET" ]; then
  cp "$TARGET" "$work/$ASSET"
  cp "$(dirname "$0")/$NAME.service" "$(dirname "$0")/env.example" "$work/"
else
  if [ "$TARGET" = latest ]; then
    base="https://github.com/$REPO/releases/latest/download"
  else
    base="https://github.com/$REPO/releases/download/$TARGET"
  fi
  for file in "$ASSET" "$NAME.service" env.example SHA256SUMS; do
    curl -fsSL --retry 3 -o "$work/$file" "$base/$file"
  done
  (cd "$work" && sha256sum --check --ignore-missing --strict SHA256SUMS)
fi
chmod 755 "$work/$ASSET"
"$work/$ASSET" version >/dev/null

mkdir -p "$(dirname "$BIN")" "$(dirname "$CONFIG")" "$(dirname "$UNIT")"
install -m 644 "$work/$NAME.service" "$UNIT"
[ ! -f "$BIN" ] || cp -p "$BIN" "$BIN.previous"
install -m 755 "$work/$ASSET" "$BIN.new"
mv "$BIN.new" "$BIN"
systemctl --user daemon-reload

if [ ! -f "$CONFIG" ]; then
  install -m 600 "$work/env.example" "$CONFIG"
  echo "Installed. Edit $CONFIG and then run: systemctl --user enable --now $NAME"
  exit 0
fi

port="$(sed -n 's/^STUDIO_ADDR=.*:\([0-9]*\)$/\1/p' "$CONFIG")"
answers() {
  for _ in $(seq 1 15); do
    sleep 1
    systemctl --user is-active --quiet "$NAME" && curl -fsS -o /dev/null "http://127.0.0.1:${port:-8097}/healthz" 2>/dev/null && return 0
  done
  return 1
}

systemctl --user enable "$NAME" >/dev/null 2>&1
systemctl --user restart "$NAME" || true
if answers; then
  echo "Running: $("$BIN" version)"
  exit 0
fi
echo "The new version does not answer:" >&2
journalctl --user -u "$NAME" -n 15 --no-pager >&2 || true
if [ -f "$BIN.previous" ]; then
  mv "$BIN.previous" "$BIN"
  systemctl --user restart "$NAME" || true
  if answers; then echo "Went back to $("$BIN" version)." >&2; else echo "The previous version does not answer either." >&2; fi
fi
exit 1
