# How It Works

## Lifecycle

```
protect(target, opts) / guard(el, opts)
  └─ existing guard for el? → disconnect it
  └─ new Guard(el, opts)
        ├─ save():   snap = Map{ attrName → value }   (guarded attributes only)
        └─ watch():  MutationObserver(el, { attributes: true, attributeFilter? })

Someone edits an attribute
  └─ observer callback (async microtask)
        ├─ lockDepth > 0 or disconnected → ignore
        ├─ for each guarded attribute in the batch (once per name):
        │     if el.getAttribute(name) === snapshot value → skip (not a violation)
        │     revert(name); count++; notify(detail) if count >= limit
        └─ obs.takeRecords()   ← discard the records our own reverts produced

update(el, fn) / guard.exec(fn)
  └─ lockDepth++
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

## Scope

- Only the element's own attributes are observed: no subtree, text or child changes. A replacement node (`outerHTML`, `replaceWith`) is not guarded.
- When `attributes` is a list, the observer uses `attributeFilter`, so unrelated attribute changes are never delivered. Membership checks use a `Set` (O(1)), and `save()` snapshots only the guarded attributes.
- Within one observer batch, each attribute name is processed at most once (`seen` set), so a burst of edits to the same attribute counts as a single violation.
- The registry is a `Map` that holds strong references. Call `unprotect()` or `disconnect()` when you remove guarded elements.

## Module format

The source is wrapped in UMD. If CommonJS is present (Node, Jest, bundlers), it uses `module.exports`. Otherwise it sets `globalThis.StateGuard` (so `window.StateGuard` in browsers). `dist/state-guard.mjs` adds a native ESM entry that re-exports the same object, both as default and as named exports. Nothing touches the DOM at load time, so the module is safe to import during SSR; guards can only be created once `MutationObserver` (and `document`, for selector targets) exists.
