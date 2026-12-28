# API Reference

```js
StateGuard.protect(target, options?)  // → Guard[]
StateGuard.guard(el, options?)        // → Guard
StateGuard.update(el, fn)             // → fn's return value | undefined
StateGuard.unprotect(target)          // → number of guards removed
StateGuard.isProtected(el)            // → boolean
StateGuard.getGuard(el)               // → Guard | undefined
StateGuard.destruct()                 // → void
StateGuard.version                    // → '2.2.0'
StateGuard.Guard                      // the class (advanced; not registered when constructed directly)
```

## TypeScript

`src/StateGuard.d.ts` is referenced by `"types"` in package.json, so no `@types` package is needed. It covers `require`, `import` (with `esModuleInterop`), and the `<script>` global. Exported types:

| Type | Description |
|---|---|
| `GuardOptions<E>` | `{ attributes?, maxAttempts?, onViolation? }` |
| `ViolationDetail` | `{ attribute, attemptedValue, restoredValue }` |
| `ViolationHandler<E>` | `(element: E, count, detail) => void` |
| `Guard<E>` | Handle: `el`, `count` (read-only), `active`, `isGuarded`, `exec`, `resetCount`, `disconnect` |
| `AttributeList`, `Target<E>`, `GuardConstructor`, `StateGuardStatic` | Supporting types |

`E` is the element type. It is inferred from the element you pass, or from a tag-name selector (`protect('input')` gives `Guard<HTMLInputElement>[]`), and is `Element` otherwise. To narrow a selector explicitly, write `protect<HTMLButtonElement>('#pay')`.

The React hook has its own definitions (`src/useStateGuard.d.ts`: `useStateGuard`, `UseStateGuardResult`, `RefObject`), and the Angular directive imports the core types directly. A Jest suite (`tests/types-sync.test.js`) fails if the declarations drift from the runtime API, and `npm run test:types` compile-checks real usage including `@ts-expect-error` cases.

## Options

| Option | Type | Default | Behavior |
|---|---|---|---|
| `attributes` | `string[]` \| `'all'` | `'all'` | Attributes to guard. Names are case-sensitive (`viewBox` on SVG). Attributes absent at snapshot time are removed if someone adds them. |
| `maxAttempts` | non-negative `number` | `3` | `onViolation` fires on every violation once `count >= maxAttempts`. `0` and `1` both mean "from the first violation". |
| `onViolation` | `(el, count, detail) => void` | `null` | Called on **every** violation from the threshold onwards. If it throws, the error is logged to `console.error` and protection carries on. |

`detail = { attribute, attemptedValue, restoredValue }`. A value of `null` means the attribute is absent.

Invalid options throw `TypeError`: a non-array/non-`'all'` `attributes`, a negative or non-finite `maxAttempts`, or a non-function `onViolation`.

## `protect(target, options?)`

`target` can be a CSS selector, an `Element`, or a `NodeList`/array of elements (non-elements are filtered out). Calling it with a selector when there is no `document` throws a clear error. The snapshot of each element's attributes is taken at this moment. Protecting an element that is already protected disconnects the old guard first, so an element never has more than one observer.

## `guard(el, options?)`

Protects a single element and returns its handle. Prefer this over `new StateGuard.Guard(el)`: a directly constructed guard observes the element but is **not** added to the registry, so `update()`, `isProtected()` and friends won't see it.

## `update(el, fn)` / `guard.exec(fn)`

1. Pauses the guard (a lock-depth counter, so nested calls are safe).
2. Runs `fn(el)` **synchronously**.
3. If it succeeds, re-snapshots the guarded attributes and returns the result of `fn`.
4. If it throws, restores the previous snapshot and re-throws.
5. Throws away the mutation records it generated itself, then resumes the guard.

If `fn` returns a promise, a warning is logged, because changes made after an `await` happen outside the gateway and get reverted. `update` on an element that is not protected does nothing and does **not** call `fn` (it returns `undefined`). `exec` on a disconnected guard throws.

## `Guard` handle

| Member | Description |
|---|---|
| `exec(fn)` | As above. Throws if the guard is disconnected. |
| `disconnect()` | Stops observing and removes the guard from the registry. Idempotent. |
| `resetCount()` | Sets `count` back to 0. |
| `isGuarded(name)` | True if changes to `name` are reverted by this guard (O(1) lookup). |
| `count` | Number of violations so far. |
| `el` | The guarded element. |
| `active` | `false` once `disconnect()` has been called. |

## Lifecycle helpers

| Method | Description |
|---|---|
| `unprotect(target)` | Disconnects the guards for the target(s); returns how many were removed. Accepts the same targets as `protect`. |
| `isProtected(el)` | True if `el` currently has a registered guard. |
| `getGuard(el)` | The registered guard for `el`, if any. |
| `destruct()` | Disconnects every registered guard and clears the registry. |

## Side effects

None. Loading the script only defines `StateGuard`. Guards hold a strong reference to their element, so call `unprotect()` or `guard.disconnect()` when you remove guarded elements from the DOM.
