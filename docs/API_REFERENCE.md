# API Reference

| Method | Returns | Description |
|---|---|---|
| `protect(target, options?)` | `Guard[]` | Guard every element matched by a selector, Element or NodeList. |
| `guard(el, options?)` | `Guard` | Guard one element. |
| `update(el, fn, token?)` | `fn`'s result \| `undefined` | Authorized synchronous change. Rolls back if `fn` throws; `undefined` (without calling `fn`) if `el` is not protected; throws on token mismatch when the guard has a token. |
| `unprotect(target)` | `number` | Stop guarding. Returns the number of guards removed. |
| `isProtected(el)` / `getGuard(el)` | `boolean` / `Guard` | Registry lookups. |
| `destruct()` | `void` | Disconnect every guard. |

Options: `attributes` (`string[]` or `'all'`, default `'all'`, names must be non-empty), `maxAttempts` (default `3`), `onViolation(el, count, { attribute, attemptedValue, restoredValue })` (detail is frozen), `watchParent` (default `false`: revert node removal/replacement), `token` (capability value required by `update()`/`exec()`).

`Guard` handle: `exec(fn, token?)`, `disconnect()`, `resetCount()`, `isGuarded(name)`, read-only `el` / `count` / `active`.

The full reference is in the [wiki](wiki/API-Reference.md).
