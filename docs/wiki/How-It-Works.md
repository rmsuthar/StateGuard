# How It Works

## Lifecycle

```
protect(target, opts) / guard(el, opts)
  └─ existing guard for el? → disconnect it
  └─ new Guard(el, opts)
        ├─ normalize + freeze options; capture state in private (#) fields
        ├─ save():   snap = Map{ attrName → value }   (guarded attributes only)
        ├─ watch():  MutationObserver(el, { attributes: true, attributeFilter? })
        └─ watchParent? → join shared parentWatchers observer for el.parentNode
  └─ register: WeakMap<Element, Guard> + WeakRef in the active set

Someone edits an attribute
  └─ observer callback (async microtask)
        ├─ lockDepth > 0 or disconnected → ignore
        ├─ for each guarded attribute in the batch (once per name):
        │     if getAttribute(name) === snapshot value → skip (not a violation)
        │     revert(name); count++; notify(frozen detail) if count >= limit
        └─ obs.takeRecords()   ← discard the records our own reverts produced

Someone removes/replaces the node (watchParent only)
  └─ parent observer callback
        ├─ lockDepth > 0 or disconnected → ignore
        ├─ el in removedNodes?
        │     replacement added? → parent.replaceChild(el, replacement)
        │     else if el detached → parent.insertBefore(el, original nextSibling)
        └─ parentObs.takeRecords(); count++; notify({ attribute: 'node', … })

update(el, fn, token?) / guard.exec(fn, token?)
  └─ token check → lockDepth++
     try   fn(el) → save()                    (success: adopt the new state)
     catch snap = prevSnap; restore() → rethrow   (failure: roll back)
     finally if lockDepth === 0: obs.takeRecords(); lockDepth--
```

## Why there is no revert loop

`setAttribute` queues a mutation record even when the value doesn't change. Version 1.1.0 treated those records as fresh tampering, which caused an endless loop. Two independent safeguards now prevent it:

1. **Compare against the snapshot.** A record counts as a violation only if the attribute's *current* value differs from the snapshot. Records from a revert, or from a change that was undone before the observer ran, are skipped.
2. **`takeRecords()`.** After processing a batch, and at the end of every `update()`, the guard empties its observer's queue. Mutations it made itself are never delivered back to it.

The second safeguard also stops authorized updates from being counted. The lock flag on its own cannot do that, because observer callbacks run after `update()` has already returned.

## Re-entrancy

The pause mechanism is a **lock-depth counter**, not a boolean, and each `exec()` call keeps its own copy of the previous snapshot. So an `onViolation` callback (or any nested code path) can safely call `update()`/`exec()` again: the inner call re-snapshots on success or rolls back to its own entry state on failure, and the outer call only resumes the observer when the outermost level finishes. There is a regression test for calling `update()` from inside `onViolation`.

## Hardening

- **Private state.** Snapshots, counters, observers and the token live in `#` fields; only `el`/`count`/`active` getters and the documented methods are reachable.
- **Frozen surface.** The exported `StateGuard` object, `Guard.prototype`, the normalized options, and every `detail` payload are `Object.freeze`d, so page scripts cannot monkey-patch the API or mutate a violation report in flight.
- **Native capture.** `MutationObserver` and `Element.prototype`'s `getAttribute`/`setAttribute`/`removeAttribute` are captured at load time (with instance-method fallback), so later prototype overrides cannot blind inspection or reversion.
- **Capability token.** When `token` is set, the authorized gateway throws on mismatch — console one-liners can no longer use `update()` without reading the token out of page JS first. Note `destruct()`/`unprotect()` are intentionally not gated (see [Security Model](Security-Model.md)).

## Scope

- Only the element's own attributes are observed (plus, with `watchParent`, its presence in the direct parent): no subtree, text or child changes. Without `watchParent`, a replacement node (`outerHTML`, `replaceWith`) is not guarded.
- When `attributes` is a list, the observer uses `attributeFilter`, so unrelated attribute changes are never delivered. Membership checks use a `Set` (O(1)), and `save()` snapshots only the guarded attributes.
- Within one observer batch, each attribute name is processed at most once (`seen` set), so a burst of edits to the same attribute counts as a single violation.
- The registry is a `WeakMap` (element → guard) plus a `Set` of `WeakRef`s used only to enumerate guards for `destruct()`. Detached elements can be garbage-collected; `disconnect()` removes the guard from both eagerly.

## Module format

The source is wrapped in UMD. If CommonJS is present (Node, Jest, bundlers), it uses `module.exports`. Otherwise it sets `globalThis.StateGuard` (so `window.StateGuard` in browsers). `dist/state-guard.mjs` adds a native ESM entry that re-exports the same object, both as default and as named exports. Nothing touches the DOM at load time, so the module is safe to import during SSR; guards can only be created once `MutationObserver` (and `document`, for selector targets) exists.
