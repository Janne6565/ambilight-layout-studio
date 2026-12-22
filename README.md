# Ambilight Layout Studio

Browser editor for [HyperHDR](https://github.com/awawa-dev/HyperHDR) LED layouts. It runs as a single small binary next
to HyperHDR on a Raspberry Pi and is meant for one person in a home network. The interface is German.

- **Setup view:** describe what hangs on the wall: screen, strip segments with overhang, wiring to the outputs of the
  LED controller, missing and switched-off LEDs. After a rebuild, a review shows what happens to each layout.
- **Editor:** compute layouts in three modes (precise, vibe, fixed zones), fine-tune zones with the mouse or by number,
  check them against a test picture, a screenshot or the live picture from HyperHDR, compare two of them.
- **Import and export:** reads and writes the LED array of HyperHDR. An imported layout keeps its exact numbers until
  you change something.

The live picture needs the HyperHDR administrator password once. The studio stores only the token it gets in return and
fetches about two single pictures per second, only while somebody looks at them. The LEDs then show the colours that
HyperHDR reads with the running layout, up to ten times a second. They are taken before smoothing, brightness and colour
calibration.

"Aktiv setzen" puts a layout on HyperHDR. The studio reads the complete configuration, backs it up, replaces only the
layout and reads the result back. HyperHDR reloads the layout without a restart. Backups are in `backups/` in the data
directory, readable only by the service user, because they contain the whole HyperHDR configuration. The last 50 and
the very first one are kept, and only their layout is ever restored.

Nothing is written to HyperHDR without a click on "Aktiv setzen" or "Wiederherstellen", or a call to a webhook you
created. Reload open tabs of the HyperHDR
web interface afterwards, otherwise their next save brings the old layout back.

**Webhooks** let home automation switch layouts. Turn one on per layout under "Mehr", "Webhooks". A `POST` to
`/hook/<token>` then activates the layout as it was last saved, without a login: whoever knows the address can switch.
If the layout already runs, nothing is written. The dialog also shows the `rest_command` entries for Home Assistant.
Backups from switching between two layouts with webhooks go to `backups/webhook/` and are not listed in the studio.

The studio also reads pins, LED counts and directions from WLED and compares them with the setup. "In WLED angleichen"
backs up the WLED configuration to `backups/wled/`, changes only the outputs and reads the result back. An output keeps
its colour order and LED type, a new one takes them from the output it replaces. WLED applies the change without a
restart. Written against the source of WLED 16.0.1. Outputs with more than one pin and network outputs are shown, but
never changed.

## Install on a Raspberry Pi (64 bit)

```sh
curl -fsSLO https://github.com/Janne6565/ambilight-layout-studio/releases/latest/download/install.sh
bash install.sh
nano ~/.config/ambilight-studio/env
systemctl --user enable --now ambilight-studio
```

A user service starts with the Pi once lingering is on: `loginctl enable-linger "$USER"`.

Run `bash install.sh` again to update. If the new version does not answer, the script puts the previous one back.

### Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `STUDIO_PUBLIC_URL` | `http://localhost:8097` | Address in the browser, also the base of the redirect URI |
| `STUDIO_ADDR` | `:8097` | Listen address |
| `STUDIO_DATA_DIR` | `~/.local/share/ambilight-studio` | Layouts, daily snapshots, session key |
| `STUDIO_HYPERHDR_URL` | `http://127.0.0.1:8090` | HyperHDR |
| `STUDIO_WLED_URL` | | WLED, for example `http://wled.local`. Without it the LED count is typed in by hand |
| `STUDIO_AUTH_MODE` | `oidc` | `none` turns the login off and only works on a loopback address |
| `STUDIO_OIDC_ISSUER` | | Issuer URL of the OpenID Connect provider |
| `STUDIO_OIDC_CLIENT_ID` | `ambilight-studio` | Public client, authorization code flow with PKCE |
| `STUDIO_OIDC_GROUP` | `ambilight-studio-users` | Value the `groups` claim has to contain |

Register `<STUDIO_PUBLIC_URL>/auth/callback` as redirect URI. A login lasts 30 days, and only the login itself needs the
provider.

**Provider unreachable?** On the Pi, this prints a link that works once within ten minutes:

```sh
set -a; . ~/.config/ambilight-studio/env; set +a
~/.local/bin/ambilight-studio login-link
```

### Data

Everything is in `workspace.json` in the data directory. Before the first change of a day the previous state goes to
`history/`, for 30 days. To restore one, stop the service, copy the file over `workspace.json` and start it again.

## Develop

Needs Go and [Bun](https://bun.sh).

```sh
make dev                                 # backend without login on 127.0.0.1:8097
cd web && bun install && bun run dev     # frontend with hot reload
make test
```

`web/src/domain` holds all calculations as plain TypeScript, `internal` the Go service: storage, login and HTTP.
