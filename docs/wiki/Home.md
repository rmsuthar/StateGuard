# StateGuard.js

StateGuard.js watches the attributes of DOM elements and reverts changes that did not go through its own update gateway. The typical use is keeping a `disabled` button disabled, or a `readonly` field read-only, when someone edits it in DevTools. With the opt-in `watchParent` mode it also reverts node removal and replacement.

- **Package:** `@rsuthar/state-guard-js` (v2.4.0, MIT)
- **Runtime:** browsers (needs `MutationObserver`); safe to import in Node and during SSR — nothing touches the DOM at load time
- **Size:** one file, [src/StateGuard.js](https://github.com/rmsuthar/StateGuard/blob/main/src/StateGuard.js), about 2.2 KB gzipped, no dependencies (CI enforces a 2500 B cap)
- **Modules:** UMD (`dist/state-guard.min.js`, the package `main`) plus a native ESM re-export (`dist/state-guard.mjs`, the `module`/`import` entry); TypeScript definitions ship in `src/`

> **Important:** StateGuard makes casual tampering harder. It is not an access-control mechanism. Anything running in the page can still call `StateGuard.destruct()` or fetch your API directly. Always enforce permissions on the server. See [Security Model](Security-Model.md).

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
| `tests/` | Jest suites: core (jsdom), React adapter harness, server, Node/SSR import, dist consistency, `.d.ts` sync; `tests/types/` holds compile-time type tests |
| `scripts/sync-version.js` | Copies the package version into the source during `npm version` |
| `scripts/check-sync.js` | `npm run check:sync`: versions, exports, bundles, gzip cap, types, CHANGELOG |
| `docs/` | GitHub Pages site, short reference pages, and this wiki |
| `.github/workflows/ci.yml` | CI: Node 18/20/22, build, coverage tests, type tests, sync check, stale-`dist/` check |
| `.github/workflows/publish.yml` | Auto-publishes to npm with provenance when a `v*` tag is pushed |

## Quick links

- New here? Start with [Getting Started](Getting-Started.md).
- Integrating? See the [API Reference](API-Reference.md) and [Framework Integration](Framework-Integration.md).
- Reporting tampering? See the [Violation Reporting Server](Violation-Reporting-Server.md).
- Curious how it avoids revert loops? See [How It Works](How-It-Works.md).
- Contributing? See [Development](Development.md) and [Known Issues](Known-Issues.md).
