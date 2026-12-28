# Getting Started

## Install

```bash
npm install @rsuthar/state-guard-js     # or: yarn add / pnpm add
```

Or load it from a CDN:

```html
<script src="https://cdn.jsdelivr.net/npm/@rsuthar/state-guard-js/dist/state-guard.min.js"></script>
```

Module formats:

- A plain `<script>` defines the `window.StateGuard` global (UMD).
- Under CommonJS or a bundler, `require('@rsuthar/state-guard-js')` returns the same object.
- Native ESM (`import StateGuard, { protect } from '@rsuthar/state-guard-js'`) resolves to `dist/state-guard.mjs`, which re-exports the full API including named exports.
- Importing is safe during SSR: the module does no DOM access at load time.

## Protect an element

```html
<button id="pay" disabled>Pay</button>
<script>
  StateGuard.protect('#pay', {
    attributes: ['disabled', 'class'],
    maxAttempts: 3,
    onViolation: (el, count, detail) => console.warn('Tampering on', el.id, count, detail)
  });
</script>
```

Removing `disabled` in DevTools now puts it straight back. `detail` is a frozen `{ attribute, attemptedValue, restoredValue }`, where `null` means the attribute is absent.

`protect` accepts a CSS selector, a single `Element`, or a `NodeList`/array of elements, and returns the created guards. The `options` argument is optional — `StateGuard.protect('#pay')` guards all attributes with the default threshold of 3.

## Change a protected element from your own code

Make the change inside `StateGuard.update`, so the new state becomes the trusted snapshot. The callback must be synchronous. If it throws, the change is rolled back and the error is re-thrown.

```js
StateGuard.update(document.getElementById('pay'), el => {
  el.disabled = false;
});
```

If you set the attribute directly (`btn.disabled = false`), StateGuard treats it as tampering and reverts it. That applies to your own code too: only changes inside `update()` (or `guard.exec()`) are authorized.

## Guard against node removal (optional)

By default only attributes are guarded. Pass `watchParent: true` to also revert `remove()`, `replaceWith()` and `outerHTML` replacement of the element itself:

```js
StateGuard.protect('#pay', {
  attributes: ['disabled'],
  watchParent: true,
  onViolation: (el, count, detail) => console.warn(detail.attribute) // 'node' for removals
});
```

Node violations report `{ attribute: 'node', attemptedValue, restoredValue }` with tag names, and count toward the same `maxAttempts` threshold. See [API Reference](API-Reference.md) for the limits (the element must already have a parent when guarded; ancestor removal is not detected).

## Require a token for updates (optional)

Pass a `token` at `protect()` time to stop console one-liners from using your own gateway — `update()`/`exec()` then throw unless given the matching token:

```js
const token = Symbol('pay-guard');
StateGuard.protect('#pay', { attributes: ['disabled'], token });
StateGuard.update(btn, el => { el.disabled = false; }, token); // ok
StateGuard.update(btn, el => { el.disabled = false; });         // throws 'invalid update token'
```

This raises the bar; it is not access control. Page JS can still read the token, and `destruct()`/`unprotect()` are not gated. See [Security Model](Security-Model.md).

## Report tampering (optional)

Point `onViolation` at your backend once the threshold is reached:

```js
onViolation: (el, count, detail) => {
  navigator.sendBeacon('/api/security/violation', new Blob([JSON.stringify({
    elementId: el.id, elementTag: el.tagName, attribute: detail.attribute,
    attempts: count, timestamp: new Date().toISOString()
  })], { type: 'application/json' }));
}
```

The repo ships an example endpoint, [server/violation-logger.js](https://github.com/rmsuthar/StateGuard/blob/main/server/violation-logger.js). See [Violation Reporting Server](Violation-Reporting-Server.md). Treat reports as low-trust telemetry — attackers can forge or suppress them.

## Try the demo

Open `index.html` in a browser (serve the repo root so `src/StateGuard.js` resolves), then try removing `disabled` from the button in DevTools. The "Unlock via Authorized Script" button shows the same change made legitimately through `StateGuard.update`.

## Next steps

- Full method and option reference: [API Reference](API-Reference.md)
- React hook and Angular directive: [Framework Integration](Framework-Integration.md)
- What StateGuard can and cannot promise: [Security Model](Security-Model.md)
