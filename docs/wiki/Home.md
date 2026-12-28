# StateGuard.js

StateGuard.js watches the attributes of DOM elements and reverts changes that did not go through its own update gateway. The typical use is keeping a `disabled` button disabled, or a `readonly` field read-only, when someone edits it in DevTools.

- **Package:** `@rsuthar/state-guard-js` (v2.2.0, MIT)
- **Runtime:** browsers (needs `MutationObserver`); safe to import in Node and during SSR — nothing touches the DOM at load time
- **Size:** one file, [src/StateGuard.js](https://github.com/rmsuthar/StateGuard/blob/main/src/StateGuard.js), about 1.7 KB gzipped, no dependencies
- **Modules:** UMD (`dist/state-guard.min.js`, the package `main`) plus a native ESM re-export (`dist/state-guard.mjs`); TypeScript definitions ship in `src/`

> **Important:** StateGuard makes casual tampering harder. It is not an access-control mechanism. Anything running in the page, including the DevTools console, can call `StateGuard.update()` or replace the element. Always enforce permissions on the server. See [Security Model](Security-Model).

## Repository map

| Path | What it is |
|---|---|
| `src/StateGuard.js` | Core library (UMD): the global `StateGuard`, or `module.exports` |
| `src/StateGuard.d.ts` | TypeScript definitions for the core (`"types"` field) |
| `src/useStateGuard.js` + `src/useStateGuard.d.ts` | React hook adapter (`./react` export) |
| `src/state-guard.dir.ts` | Angular standalone directive (`./angular` export) |
| `server/violation-logger.js` | Example Express endpoint: validates, rate-limits and logs tamper reports |
| `dist/state-guard.min.js` | Terser-minified UMD build (the package `main` / `require` entry) |
| `dist/state-guard.mjs` | Native ESM entry (`import` entry; re-exports the UMD API) |
| `index.html` | Local demo page |
| `tests/` | Jest suites: core (jsdom), Node/SSR import, dist consistency, `.d.ts` sync; `tests/types/` holds compile-time type tests |
| `scripts/sync-version.js` | Copies the package version into the source during `npm version` |
| `docs/` | GitHub Pages site, short reference pages, and this wiki |
| `.github/workflows/ci.yml` | CI: Node 18/20/22, build, test, type tests, stale-`dist/` check, upload |

## Quick links

- New here? Start with [Getting Started](Getting-Started).
- Integrating? See the [API Reference](API-Reference) and [Framework Integration](Framework-Integration).
- Reporting tampering? See the [Violation Reporting Server](Violation-Reporting-Server).
- Curious how it avoids revert loops? See [How It Works](How-It-Works).
- Contributing? See [Development](Development) and [Known Issues](Known-Issues).
