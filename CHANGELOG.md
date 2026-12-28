# Changelog

## 2.4.2 — 2026-12-28

### Added
- Angular directive tests in `tests/adapters.test.js`: the real `state-guard.dir.ts` is transpiled with the repo's `typescript` and run in a `vm` sandbox with stubbed `@angular/core`, covering init protection, violation emission, `update()`, `resetCount()`, `ngOnChanges` recreation, and destroy cleanup.

### Docs
- Added **Performance & Scale** section to `README.md` and **~0 Idle CPU at Scale** highlight to `docs/index.html`.

## 2.4.1 — 2026-12-28

### Fixed
- Absolute GitHub URLs in `README.md` so links resolve properly on npmjs.com.
- Added `homepage`, `repository`, `bugs`, and `engines` metadata to `package.json`.

## 2.4.0 — 2026-12-28

### Added
- `watchParent` option: observes the parent's `childList` and reverts removal/replacement of the guarded element, reporting `{ attribute: 'node', ... }`.
- `token` capability option: when set at `protect()`/`guard()` time, `update()`/`exec()` throw unless given the identical value.
- React adapter tests (`tests/adapters.test.js`) running the real hook in a `vm` harness with stubbed React hooks.
- Coverage gates: `npm run test:coverage` with thresholds (80% branches, 90% functions/lines/statements), run in CI.
- Auto-publish workflow (`.github/workflows/publish.yml`): publishes to npm with provenance on `v*` tags after verifying the tag matches `package.json`.

### Changed
- Guard state moved to private (`#`) fields; the public API, `Guard.prototype`, options and `detail` payloads are frozen.
- Native `MutationObserver` and `Element.prototype` attribute methods are captured at load time so later prototype overrides cannot blind the guard.
- Option validation rejects empty/whitespace-only attribute names and non-boolean `watchParent`.
- `scripts/check-sync.js` enforces a 2500 B gzipped cap on `dist/state-guard.min.js`.

### Performance
- `watchParent` record scan no longer allocates an `Array` per mutation record (indexed `NodeList` scan with early exit).
- Violation `detail` payloads are frozen only when a callback will actually receive them (still frozen for all delivered reports).
- A `FinalizationRegistry` prunes `activeGuards` entries for guards collected without `disconnect()`; explicit `disconnect()` unregisters eagerly.
- `useStateGuard` compares attribute-list contents before re-serializing the dependency key, skipping `JSON.stringify` on repeat renders.
- `watchParent: true` multiplexes sibling guards sharing a `parentNode` through a single shared `MutationObserver`.
- `#handle()` fast-paths single-record batches without allocating a `Set`, and `#save()` / `#restore()` use indexed attribute loops without `Array.from`.

## 2.3.0 — 2026-12-28

### Added
- Native ESM entry point (`dist/state-guard.mjs`) and `package.json` `"exports"` map (`.` / `./react` / `./angular`).
- TypeScript definitions for the React hook (`src/useStateGuard.d.ts`) and `resetCount` helper in `useStateGuard`.
- TypeScript definitions for the core (`src/StateGuard.d.ts`, the `"types"` field in package.json). They cover `require`, `import` (esModuleInterop) and the `<script>` global. Tag-name selectors narrow the element type, and `onViolation`, `update()` and `exec()` are fully typed.
- `npm run test:types`: compile-time tests, including `@ts-expect-error` cases, run in CI and before a release.
- `npm run check:sync` (`scripts/check-sync.js`): verifies versions, package `exports`, ESM/CJS bundles, types, and `CHANGELOG.md` stay in sync.
- A Jest check that fails if the runtime API and the declarations drift apart, plus unit tests for `server/violation-logger.js`.

### Fixed
- Re-entrant `update()` / `exec()` calls now use a lock depth counter and per-call snapshot rollback so nested updates cannot prematurely unlock the guard.
- `save()` now snapshots only guarded attributes and `isGuarded()` uses a `Set` for O(1) lookup.
- `server/violation-logger.js` now parses `TRUST_PROXY` env values (`'true'`, `'false'`, numeric hop count) properly.

### Changed
- `StateGuardDirective` now imports `StateGuard` directly, supports `ngOnChanges`, and exposes `resetCount()`.
- Registry uses `WeakMap` + `WeakRef` so detached DOM elements can be garbage-collected.
- Removed `javascript-obfuscator` and `dist/state-guard.obf.js`.
- The Angular directive uses the new types instead of `any`. `StateGuardViolation` now extends `ViolationDetail`.

## 2.0.0 — 2026-11-23

### Fixed
- **Infinite revert loop:** a single tamper no longer re-triggers the observer forever. Before this fix, one change could fire `onViolation` hundreds of times and freeze the tab.
- **React hook and Angular directive** now work. They previously called an unexported `StateGuard.Guard` and always threw.
- If an `update()` callback throws, protection no longer stays disabled. The changes are rolled back and the error is re-thrown.
- Authorized `update()` changes are no longer counted as violations.
- Protecting the same element twice no longer leaks a second observer.
- `maxAttempts: 0` is now honored instead of silently becoming `3`.
- A throwing `onViolation` callback no longer interrupts reverting.
- `window.StateGuard` is now actually set when the library is loaded as a plain `<script>` (UMD wrapper).
- The React hook no longer recreates the guard on every render.

### Changed
- **Breaking:** the library no longer overrides `console.clear` globally.
- **Breaking:** invalid options (a non-array `attributes`, a negative `maxAttempts`, a non-function `onViolation`) now throw `TypeError` instead of misbehaving.
- `onViolation` now receives a third argument, `detail`: `{ attribute, attemptedValue, restoredValue }`.
- `protect()` now accepts an `Element` or a `NodeList` as well as a selector, and returns the created guards. `options` is optional.
- Removed the package `"module"` field, which pointed at a non-ESM file.
- The library can now be imported in Node and during SSR without a DOM.
- The Angular directive is `standalone` and adds a `maxAttempts` input and a `(violation)` output.
- Example server: JSON-lines logging (prevents log injection), input validation, per-IP rate limiting, a 4 KB body limit, and server-side timestamps.
- CI: actions v4, a Node 18/20/22 matrix, `npm ci`, pull-request runs, and a check for a stale `dist/`.
- Release: `dist/` is rebuilt and committed together with the version bump through the npm `version` hook.

### Added
- `StateGuard.guard(el, opts)`, `unprotect(target)`, `isProtected(el)`, `getGuard(el)`, `version`, and the exported `Guard` class with `disconnect()` and `resetCount()`.
- Test suite: 38 tests covering reverting, the revert-loop regression, thresholds, updates, rollback, lifecycle, validation, the Node environment, and dist/version consistency.
