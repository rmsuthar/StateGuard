# Known Issues

## Resolved in 2.0.0

The 2026-11-23 code review found the following problems in v1.1.0. All of them are fixed in 2.0.0, and the ones that can be tested in jsdom have regression tests. See [CHANGELOG](https://github.com/rmsuthar/StateGuard/blob/main/CHANGELOG.md).

| # | Issue | Fix |
|---|---|---|
| 1 | One tamper caused an endless revert loop (1,001 callbacks in testing) | Compare with the snapshot, plus `takeRecords()` |
| 2 | React and Angular adapters always threw (`Guard` not exported) | `guard()` API; adapters rewritten |
| 3 | A throwing `update()` callback disabled protection for good | `try/finally`, with rollback |
| 4 | Authorized updates counted as violations | `takeRecords()` in `exec` |
| 5 | Global `console.clear` override; crashed on SSR import | Removed; UMD wrapper does no DOM access at load time |
| 6 | Duplicate `protect()` leaked observers | Existing guard is disconnected first |
| 7 | `"module"` pointed at a non-ESM file | Field removed (later restored pointing at the real `.mjs` entry) |
| 8 | React hook recreated the guard every render | Stable dependency key, plus a ref for the callback |
| 9 | `maxAttempts: 0` became 3; `protect()` without options threw | `??`-style default; options are optional |
| 10 | Server log injection, trusted client fields, no limits | JSON lines, validation, rate limit, body limit |
| 11 | CI on the retired `upload-artifact@v3`; release tagged a stale `dist/` | Actions v4; npm `version` hook |
| 12 | Committed `.env` and `.DS_Store`; leftover AI text and outdated examples in the docs | Removed; README rewritten |

## Resolved in 2.3.0 and 2.4.0

| Issue | Fix |
|---|---|
| Re-entrant `update()`/`exec()` could prematurely unlock the guard | Lock-depth counter with per-call snapshot rollback |
| No native ESM build; bundlers relied on CommonJS interop | `dist/state-guard.mjs` plus an `exports` map (`.`, `./react`, `./angular`) and a restored `"module"` field |
| No types for the React hook | `src/useStateGuard.d.ts` (`useStateGuard`, `UseStateGuardResult`, `RefObject`) |
| `TRUST_PROXY` env values parsed as plain strings | `parseTrustProxy` handles `'true'`, `'false'` and numeric hop counts |
| `save()` snapshotted unguarded attributes; linear guard checks | Snapshots only guarded attributes; `isGuarded()` uses a `Set` |
| Strong registry references kept detached elements alive | `WeakMap` registry + `WeakRef` active set; eager removal on `disconnect()` |
| Console one-liner could use the authorized gateway | Optional capability `token` for `update()`/`exec()` |
| Node replacement (`outerHTML`) silently dropped the guard | Opt-in `watchParent` mode reverts removal/replacement |
| API and prototype patchable from page JS | Frozen API/prototype/options/details, private fields, native DOM methods captured at load |
| No React adapter or server tests | `tests/adapters.test.js` (`vm` harness, no `react` dep) and `tests/server.test.js` (mocked `express`) |
| No coverage or size gates; manual releases | `test:coverage` thresholds, 2500 B gzip cap in `check:sync`, auto-publish on `v*` tags |
| One parent observer per guarded element; per-record allocations | Shared `parentWatchers` observer per parent; indexed scans and single-record fast path |

## Still open

- **No Angular directive tests.** The React hook is covered, but testing the directive still needs Angular test tooling.
- **Adapters don't expose `watchParent`/`token`.** Only the core API supports node protection and capability tokens.
- **`destruct()`/`unprotect()` are ungated** even when a token is set — by design, since legitimate teardown needs them, but it bounds what the token promises.
- **`watchParent` limits:** the element must have a parent when guarded; moves to another parent and ancestor (subtree) removal are not detected.
- **No subtree or text protection.** Only the element's own attributes (and, with `watchParent`, its presence in the direct parent) are guarded.
- **Framework re-renders** of guarded attributes count as tampering. This is by design and documented in [Framework Integration](Framework-Integration).
- **Extension false positives.** Browser extensions that rewrite attributes (translators, password managers) can trip the guard for legitimate users. Prefer narrow `attributes` lists and think twice before auto-punishing.
