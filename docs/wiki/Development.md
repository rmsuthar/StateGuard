# Development & Release

## Scripts

| Command | What it does |
|---|---|
| `npm test` | Jest: core suite in jsdom, plus Node-environment, dist and `.d.ts`-sync suites (43 tests) |
| `npm run build` | `terser` → `dist/state-guard.min.js` (keeps the `/*!` license banner) |
| `npm run test:types` | `tsc` over `tests/types/`, which checks the `.d.ts` against real usage and `@ts-expect-error` cases |
| `npm run release` | `npm test && npm run test:types && npm version minor` |
| `version` (npm hook) | Runs inside `npm version`: `scripts/sync-version.js` → build → `git add src/StateGuard.js dist` |

Because the rebuild happens in the `version` hook, the release commit and tag contain the matching `dist/` and the matching `StateGuard.version`.

## Tests

| File | Covers |
|---|---|
| `tests/state-guard.test.js` | Reverting (removed, modified, injected and SVG attributes), the revert-loop regression, thresholds and the `detail` payload, `maxAttempts: 0`, throwing callbacks, `update()` (keep, return value, rollback, async warning, re-entrancy from `onViolation`), single observer per element, `guard`/`unprotect`/`destruct`, option validation, no `console.clear` patch |
| `tests/node-env.test.js` | The module loads with no `window` or `document` |
| `tests/types-sync.test.js` | Members of `StateGuardStatic` and `Guard` in the `.d.ts` match the runtime API; `"types"` points at a published file |
| `tests/types/*.ts` | Compile-time type tests (module import and UMD global). Run by `npm run test:types`, not Jest |
| `tests/dist.test.js` | `dist/state-guard.min.js` exposes the same API and version as the source; `dist/state-guard.mjs` exists and re-exports every API member; the source version equals `package.json` |

MutationObserver delivery is asynchronous, so tests `await` a `setTimeout(0)` flush after each mutation.

## Version sync

The version lives in `package.json`. `scripts/sync-version.js` copies it into the `VERSION` constant in `src/StateGuard.js` during the npm `version` hook, then rebuilds `dist/`. If the two ever disagree, `tests/dist.test.js` fails.

## CI

`.github/workflows/ci.yml` runs on push and on pull requests across Node 18, 20 and 22:
`npm ci` → build → test → test:types → check:sync. On Node 20 it also fails the job if the committed `dist/state-guard.min.js` differs from a fresh build, and uploads `dist/` as an artifact.

`.github/workflows/publish.yml` runs when a `v*` tag is pushed: it runs the full build, test, type, and sync checks, verifies the tag matches `package.json`, and publishes to npm with provenance using `secrets.NPM_TOKEN`.
