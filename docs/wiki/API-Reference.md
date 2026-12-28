# API Reference

```js
StateGuard.protect(target, options?)  // → Guard[]
StateGuard.guard(el, options?)        // → Guard
StateGuard.update(el, fn, token?)     // → fn's return value | undefined
StateGuard.unprotect(target)          // → number of guards removed
StateGuard.isProtected(el)            // → boolean
StateGuard.getGuard(el)               // → Guard | undefined
StateGuard.destruct()                 // → void
StateGuard.version                    // → '2.4.0'
StateGuard.Guard                      // the class (advanced; not registered when constructed directly)
```

The exported object and `Guard.prototype` are frozen, and guard internals live in private (`#`) fields, so page scripts cannot reconfigure a guard except through this API.

## TypeScript

`src/StateGuard.d.ts` is referenced by `"types"` in package.json, so no `@types` package is needed. It covers `require`, `import` (with `esModuleInterop`), and the `<script>` global. Exported types:

| Type | Description |
|---|---|
| `GuardOptions<E>` | `{ attributes?, maxAttempts?, onViolation?, watchParent?, token? }` |
| `ViolationDetail` | `{ attribute, attemptedValue, restoredValue }` |
| `ViolationHandler<E>` | `(element: E, count, detail) => void` |
| `Guard<E>` | Handle: `el`, `count` (read-only), `active`, `isGuarded`, `exec`, `resetCount`, `disconnect` |
| `AttributeList`, `Target<E>`, `GuardConstructor`, `StateGuardStatic` | Supporting types |

`E` is the element type. It is inferred from the element you pass, or from a tag-name selector (`protect('input')` gives `Guard<HTMLInputElement>[]`), and is `Element` otherwise. To narrow a selector explicitly, write `protect<HTMLButtonElement>('#pay')`.

The React hook has its own definitions (`src/useStateGuard.d.ts`: `useStateGuard`, `UseStateGuardResult`, `RefObject`), and the Angular directive imports the core types directly. A Jest suite (`tests/types-sync.test.js`) fails if the declarations drift from the runtime API, and `npm run test:types` compile-checks real usage including `@ts-expect-error` cases.

## Options

| Option | Type | Default | Behavior |
|---|---|---|---|
| `attributes` | `string[]` \| `'all'` | `'all'` | Attributes to guard. Names are case-sensitive (`viewBox` on SVG) and must be non-empty. Attributes absent at snapshot time are removed if someone adds them. |
| `maxAttempts` | non-negative `number` | `3` | `onViolation` fires on every violation once `count >= maxAttempts`. `0` and `1` both mean "from the first violation". Node violations count toward the same threshold. |
| `onViolation` | `(el, count, detail) => void` | `null` | Called on **every** violation from the threshold onwards. If it throws, the error is logged to `console.error` and protection carries on. |
| `watchParent` | `boolean` | `false` | Also observe the parent's `childList` and revert removal/replacement of the element itself (see below). |
| `token` | `unknown` | `undefined` | When set, `update()`/`exec()` throw `'invalid update token'` unless given the identical (`===`) value. A `Symbol` is a good choice. |

`detail = { attribute, attemptedValue, restoredValue }`, frozen with `Object.freeze`. For attribute violations a value of `null` means the attribute is absent. For node violations (`watchParent`) the detail is `{ attribute: 'node', attemptedValue, restoredValue }`, where the values are tag names (`attemptedValue` is `null` for a plain removal).

Invalid options throw `TypeError`: a non-array/non-`'all'` `attributes`, an empty or whitespace-only attribute name, a negative or non-finite `maxAttempts`, a non-function `onViolation`, or a non-boolean `watchParent`.

## `protect(target, options?)`

`target` can be a CSS selector, an `Element`, or a `NodeList`/array of elements (non-elements are filtered out). Calling it with a selector when there is no `document` throws a clear error. The snapshot of each element's attributes is taken at this moment. Protecting an element that is already protected disconnects the old guard first, so an element never has more than one observer.

## `guard(el, options?)`

Protects a single element and returns its handle. Prefer this over `new StateGuard.Guard(el)`: a directly constructed guard observes the element but is **not** added to the registry, so `update()`, `isProtected()` and friends won't see it.

## `update(el, fn, token?)` / `guard.exec(fn, token?)`

1. Checks the capability token (throws `'invalid update token'` on mismatch when the guard has one).
2. Pauses the guard (a lock-depth counter, so nested calls are safe).
3. Runs `fn(el)` **synchronously**.
4. If it succeeds, re-snapshots the guarded attributes and returns the result of `fn`.
5. If it throws, restores the previous snapshot and re-throws.
6. Throws away the mutation records it generated itself, then resumes the guard.

If `fn` returns a promise, a warning is logged, because changes made after an `await` happen outside the gateway and get reverted. `update` on an element that is not protected does nothing and does **not** call `fn` (it returns `undefined`). `exec` on a disconnected guard throws.

## `watchParent` node protection

When enabled, the guard joins the shared `{ childList: true }` observer for `el.parentNode` (one observer per parent, held in a `WeakMap` and disconnected when its last guard leaves). If the element is removed:

- **Replaced** (an element was added in the same mutation batch): the original element is put back with `replaceChild`, evicting the replacement.
- **Plain removal** (`remove()`, `innerHTML` clearing): the element is re-inserted at its original position (`nextSibling`, or appended if that anchor is gone).

The violation counts and notifies like any other, with `attribute: 'node'`. Limits:

- The element must **already have a parent** when `protect()` runs — guarding a detached node watches attributes only.
- Only the **direct** parent is observed: moving the element to another parent, or removing an ancestor (taking the whole subtree), is not detected.
- The parent observer is disconnected by `disconnect()`/`unprotect()`/`destruct()` along with the attribute observer.

## `Guard` handle

| Member | Description |
|---|---|
| `exec(fn, token?)` | As above. Throws if the guard is disconnected, or on token mismatch. |
| `disconnect()` | Stops both observers and removes the guard from the registry. Idempotent. |
| `resetCount()` | Sets `count` back to 0. |
| `isGuarded(name)` | True if changes to `name` are reverted by this guard (O(1) lookup). |
| `count` | Number of violations so far (read-only getter). |
| `el` | The guarded element (read-only getter). |
| `active` | `false` once `disconnect()` has been called (read-only getter). |

## Lifecycle helpers

| Method | Description |
|---|---|
| `unprotect(target)` | Disconnects the guards for the target(s); returns how many were removed. Accepts the same targets as `protect`. |
| `isProtected(el)` | True if `el` currently has a registered guard. |
| `getGuard(el)` | The registered guard for `el`, if any. |
| `destruct()` | Disconnects every registered guard (tracked via `WeakRef`s) and clears the set. |

## Side effects

None at load time — loading the script only defines `StateGuard` (and captures native DOM references). The registry is a `WeakMap`, so detached elements can be garbage-collected; call `unprotect()` or `guard.disconnect()` when you want to stop observing immediately rather than waiting for collection.
