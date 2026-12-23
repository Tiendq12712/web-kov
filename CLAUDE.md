# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language

Communicate with the user entirely in Vietnamese: replies, questions, task lists, summaries and command descriptions.

## What this is

KPI progress dashboard for the KiotViet "SC Online" team. A static site (plain HTML/CSS/ES modules, no build step, no npm, no third-party libraries) that reads Google Sheets with the viewer's own Google token; only `@kiotviet.com` accounts listed in the config Sheet can sign in. UI text, code comments, test names and commit messages are all in Vietnamese; follow that.

`README.md` covers Google Cloud setup, the config Sheet's tabs, the CRM and call-report export tools, the Chrome cookie extension and hosting.

## Commands

```bash
python3 serve.py 8080          # static dev server, no caching
```

```bash
~/Downloads/Tool_KiotViet_CRM_MacOS/venv/bin/python3 server.py 8080   # same site plus the /api/ used by Settings (CRM sync, call export)
```

```bash
sh scripts/check.sh            # all tests: Python checks, then tests/smoke.html in headless Chrome
```

```bash
python3 tests/test_job_errors.py     # one Python test file (also test_call_report.py)
```

```bash
sh scripts/build-pages.sh docs # publish to GitHub Pages: checks, copies the site into docs/, checks again
```

There is no linter. `check.sh` skips the browser tests, and still exits 0, if Chrome is missing (override the path with `CHROME=`). The browser suite has no single-test filter: all cases are `test('name', fn)` blocks in `tests/smoke.html`.

To see the whole app without Google sign-in, run `python3 serve.py 8091` and open `/tests/preview.html?tab=overview&role=member&tone=pink`. It uses fake data from `tests/fixtures.js` and only runs on port 8091, because it wipes the `kpi.*` localStorage of its origin. For the same reason, don't open `tests/smoke.html` on the port where you are really signed in.

## Releasing

- `docs/` is the committed, published copy (GitHub Pages serves `main:/docs`). Never edit it by hand; edit the root sources and run `build-pages.sh docs`. `dist/` is the ignored Cloudflare output.
- `.githooks/pre-push` (enabled through `core.hooksPath`) blocks a push when `js/`, `css/` or `sw.js` differ from `docs/`, or the checks fail. It does not compare `index.html`, `icons/` or the other root files, so rebuild after changing those too.
- `sw.js` lists every shipped file in `SHELL`. A new JS or CSS file must be added there (the smoke test also takes its module list from it), and a release that changes shipped files bumps the `CACHE` version (`kpi-shell-vN`).

## Architecture

**Data flow.** The config Sheet (`CONFIG.configSheet` in `js/config.js`) holds accounts and the list of report links. `js/directory.js` turns the links into months (one Sheet tab per month) and special sources picked by the row's name (PBI, HR, call data, Zalo, add-on, library…). `js/data.js` is the single loading layer: it memoizes per source and month, exposes `loadX()` / `hasX()` pairs, and keeps detail rows in IndexedDB (`js/persist.js`). `js/sheet.js` calls the Sheets API and maps the KPI tab by column letters (the `ONLINE` constant), so a layout change in the Sheet lands there.

**Layers.** Domain modules in `js/*.js` parse rows and compute results; `js/views/*.js` turn those into markup; `js/app/*.js` holds shared state and orchestration pulled out of `js/main.js`.

**Rendering.** There is one mutable `state` object (`js/app/state.js`). `renderView()` in `main.js` rebuilds the current tab's whole markup; `currentPage()` routes by `state.tab`, and `lazyTab()` handles load-on-first-open. Events are delegated on `document` through `data-*` attributes and element ids, not bound per element. Search boxes re-mount only the table body so the input keeps focus. Modules in `js/app/` call back into main through `js/app/hooks.js` to avoid import cycles.

**Markup.** Build HTML only with the `html` tag from `js/dom.js`, which escapes interpolated values; `raw()` is for trusted strings only.

**Adding a tab** touches the view, the loader in `data.js`, a `state` slice, the branch in `currentPage()`, `js/app/nav.js`, `SHELL` in `sw.js`, and the slice resets in `refreshSession()` and, for detail data, `onSynced`.

**Roles** are `admin`, `manager`, `member`. Views take `manager` / `code` options so members see only their own rows. `CONFIG.pausedTabs` locks tabs for everyone but Admin. This is client-side only; real data access is Google's Sheet sharing.

**Sign-in and caching.** Tokens and a data snapshot (`js/snapshot.js`) live in localStorage for the current day only. Bump `VERSION` in `snapshot.js` when the shape or calculation of saved data changes. An `auth` error from a loader must go to `authLost()` without re-rendering, otherwise the expired token is retried in a loop.

**Optional data bridge.** `scripts/apps-script/data-proxy.gs` lets staff read reports without Sheet sharing. It is off while `CONFIG.proxyUrl` is empty. That line is a ternary on `globalThis.__noProxy` so the test harness can force the bridge off: put a deployment URL in the second branch only.

**Local server.** `server.py` imports the external CRM tool from `KV_TOOL_DIR` and runs exports with `call_report.py`. It binds to 127.0.0.1, checks Host/Origin and the `X-KV-Client` header, and keeps cookies in memory only. None of the Python is published: `build-pages.sh` copies an explicit file list.

**CSS** loads in order `styles.css`, `layout-side.css`, `theme-soft.css`, so later files override earlier ones. There is also a pink tone (`data-tone="pink"`) and a phone layout where `#view` is the scroll container.

## Data handling

Keep real staff or customer data out of tracked files; test fixtures use invented people. `bao-cao-local/` is ignored and holds local reports. Never commit the CRM tool's `credentials.json` or `cookie.txt`.
