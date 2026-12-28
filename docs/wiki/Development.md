# Development & Release

## Scripts

| Command | What it does |
|---|---|
| `npm test` | Jest: core suite in jsdom, React adapter harness, server, Node-environment, dist and `.d.ts`-sync suites (56 tests) |
| `npm run test:coverage` | Same suites with coverage; fails unless `src/StateGuard.js` meets the thresholds (branches 80%, functions/lines/statements 90%) |
| `npm run build` | `terser` → `dist/state-guard.min.js` (keeps the `/*!` license banner) |
| `npm run test:types` | `tsc` over `tests/types/`, which checks the `.d.ts` against real usage and `@ts-expect-error` cases |
| `npm run check:sync` | `scripts/check-sync.js`: versions, `exports` targets, CJS/ESM bundle parity, 2500 B gzip cap, types file, CHANGELOG section |
| `npm run release` | `npm test && npm run test:types && npm run check:sync && npm version minor` |
| `version` (npm hook) | Runs inside `npm version`: `scripts/sync-version.js` → build → `git add src/StateGuard.js dist` |

Because the rebuild happens in the `version` hook, the release commit and tag contain the matching `dist/` and the matching `StateGuard.version`.

## Tests

| File | Covers |
|---|---|
| `tests/state-guard.test.js` | Reverting (removed, modified, injected and SVG attributes), the revert-loop regression, thresholds and the `detail` payload, `maxAttempts: 0`, throwing callbacks, `update()` (keep, return value, rollback, async warning, re-entrancy from `onViolation`), `watchParent` removal/replacement, shared parent observers, token gating, frozen API, single observer per element, `guard`/`unprotect`/`destruct`, option validation, no `console.clear` patch |
| `tests/adapters.test.js` | Real adapter sources in `vm` sandboxes: the React hook with stubbed hooks, the Angular directive transpiled with `typescript` and run against stubbed `@angular/core` |
| `tests/server.test.js` | `server/violation-logger.js` against a mocked `express` (no dependency installed): `TRUST_PROXY` parsing, payload validation and log sanitizing, per-IP rate limiting |
| `tests/node-env.test.js` | The module loads with no `window` or `document` |
| `tests/types-sync.test.js` | Members of `StateGuardStatic` and `Guard` in the `.d.ts` match the runtime API; `"types"` points at a published file |
| `tests/types/*.ts` | Compile-time type tests (module import and UMD global). Run by `npm run test:types`, not Jest |
| `tests/dist.test.js` | `dist/state-guard.min.js` exposes the same API and version as the source; `dist/state-guard.mjs` exists and re-exports every API member; the source version equals `package.json` |

MutationObserver delivery is asynchronous, so tests `await` a `setTimeout(0)` flush after each mutation.

## Version sync

The version lives in `package.json`. `scripts/sync-version.js` copies it into the `VERSION` constant in `src/StateGuard.js` during the npm `version` hook, then rebuilds `dist/`. `scripts/check-sync.js` independently verifies the whole chain: source/dist versions, CJS export parity, ESM named-export parity plus default-export version, the 2500 B gzipped cap, the `types` file, every `exports` target, and a matching `## x.y.z` CHANGELOG section. If any link disagrees, the check (and CI) fails.

## CI

`.github/workflows/ci.yml` runs on push and on pull requests across Node 18, 20 and 22:
`npm ci` → build → test:coverage → test:types → check:sync. On Node 20 it also fails the job if the committed `dist/state-guard.min.js` differs from a fresh build, and uploads `dist/` as an artifact.

`.github/workflows/publish.yml` publishes to npm when a `v*` tag is pushed: install → build → test → test:types → check:sync on Node 24, then a guard that the tag matches `package.json`'s version, then `npm publish --provenance --access public` via OIDC Trusted Publishing (no `NPM_TOKEN` secret required). So a release is `npm run release` (which creates the version commit and tag) followed by pushing the tag.
