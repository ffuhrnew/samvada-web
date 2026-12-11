# samvada-web

Web UI (Vue 3 + Vite) for [samvada](https://github.com/ffuhrnew/samvada), a Reticulum / LXMF client core with plugins.

The web UI is a **pure client of the core API** (HTTP `/api/v1` + WebSocket `/ws`). It is a static app:
conversations, network/announce list, NomadNet page browser (Pages), settings with your own node (second name) and its
page editor, plugin switches, and one sidebar entry per enabled plugin page.
If the core runs with `--token`, the page asks for the token once and sends it with every call.

## Develop

    npm install
    npm run dev          # http://localhost:5173, proxies /api and /ws to the core
    npm test             # Micron parser and transfer helper tests (node:test)
    npm run build        # static files in dist/

The core address for `dev` and `preview` comes from `SAMVADA_URL` (default `http://127.0.0.1:8000`), e.g.
`SAMVADA_URL=http://10.10.10.156:8000 npm run dev -- --host` to reach a test container from another machine.

## Serve

The UI and the API must share one origin, because the core rejects cross-origin requests. Two ways:

1. **From the core:** `samvada --ui-dir /opt/samvada/ui` serves the UI next to the API. No Node needed on the server:
   every release has a built `samvada-web-dist.tar.gz`:

       mkdir -p /opt/samvada/ui
       curl -L https://github.com/ffuhrnew/samvada-web/releases/latest/download/samvada-web-dist.tar.gz | tar -xz -C /opt/samvada/ui

2. **Any web server** that serves `dist/` and proxies `/api` and `/ws` (WebSocket) to the core,
   e.g. Caddy: `handle /api/* { reverse_proxy core:8000 }`, `handle /ws { reverse_proxy core:8000 }`, `file_server`.
   For a quick look, `npm run preview` does exactly that.

Release: push a tag `vX.Y.Z`; `.github/workflows/release.yml` builds and attaches the archive.

## Layout

| Path | What |
|---|---|
| `src/api.js` | API client, WebSocket events, shared state |
| `src/App.vue`, `src/components/` | views: conversations, network, settings, plugin pages, Micron |
| `src/micron.js` | Micron markup parser, front-end independent |
| `src/transfer.js` | transfer ids, cancel detection, cache wording, progress (pure helpers) |
| `tests/` | unit tests |

## Contract

The API is defined by the core repo ([`docs/api-v1.md`](https://github.com/ffuhrnew/samvada/blob/main/docs/api-v1.md),
[`docs/openapi.json`](https://github.com/ffuhrnew/samvada/blob/main/docs/openapi.json),
[`docs/plugin-api-v1.md`](https://github.com/ffuhrnew/samvada/blob/main/docs/plugin-api-v1.md)). It is frozen since 1.0.0
(only additive changes); this UI follows **API 1.1.0** (page cache, transfer progress and abort) and ignores unknown
fields and events. The UI only uses what the API offers; missing features are requested in the core, not worked around here.

Page browser details (API 1.1.0): a cached page shows "From the cache, N s old." with a *Reload* link; the reload button
and that link ask the node again (`refresh=1`), back/forward may use the cache. Every page load and download carries its
own `transfer` id, shows a progress bar from `transfer.progress` events and has a *Cancel* button
(`DELETE /api/v1/transfers/{id}`; the answer `409 cancelled` is shown as "Cancelled", not as an error). The core delivers
a file as a whole (no byte streaming): the bar shows how much has arrived at the core.

## License

Apache-2.0, see `LICENSE` and `NOTICE` (with a note on Reticulum by Mark Qvist).
