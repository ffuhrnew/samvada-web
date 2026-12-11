# samvada-web – notes for Claude

- Answer the user in German; code, comments, commits in English (comments explain what / why / how). Tests.
- This repo is ONLY the web UI (static Vue app). It talks to the core via /api and /ws on its own origin.
- Contract: core repo ffuhrnew/samvada, `docs/api-v1.md` + `docs/openapi.json`.
  Gaps in the API → note them for the core, don't work around them here.
- Test: `npm install && npm test && npm run build`. Manual check: `npm run preview` against a core.
- Shared test containers: web uses samvada-three (10.10.10.156:8000). Status of this repo: OpenCloud `/samvada/samvada-web.md` (front-end instance space; the core plan lives elsewhere).
- Done with core API 1.1.0 (core 0.1.0): page cache note + reload (`refresh=1`), transfer ids, progress bar, cancel (src/transfer.js, Browser.vue); checked in a real browser against a slow FakeEngine core.
- Done with core API 1.0.0 (main 3b09c19): file downloads, identify, node files, new plugin UI nodes, select options, refresh_seconds, announce.sent.
- Known TODOs: UI tests beyond the Micron parser and transfer helpers, error states (core gone, wrong token, WebSocket loss) – work package W2. Byte streaming of large files is not possible (Reticulum delivers resources whole).
- Deploy: core serves dist/ via `--ui-dir` (core main 3b09c19+ for files/identify); releases built by .github/workflows/release.yml.
