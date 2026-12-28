# Framework Integration

Both adapters are thin wrappers around `StateGuard.guard()` and use only `exec()`, `disconnect()` and `resetCount()`. They are exposed through the package `exports` map as `@rsuthar/state-guard-js/react` and `@rsuthar/state-guard-js/angular`, with TypeScript definitions included.

## React: `useStateGuard(options)` ([src/useStateGuard.js](https://github.com/rmsuthar/StateGuard/blob/main/src/useStateGuard.js))

```jsx
import { useStateGuard } from '@rsuthar/state-guard-js/react';

function PayButton({ onTamper }) {
  const { elRef, safeUpdate, resetCount } = useStateGuard({
    attributes: ['disabled'],
    maxAttempts: 2,
    onViolation: (el, count, detail) => onTamper(detail)
  });
  return <button ref={elRef} disabled>Pay</button>;
}
// safeUpdate(el => el.removeAttribute('disabled'));
```

Return value: `{ elRef, safeUpdate, resetCount }`.

- The guard is created after mount and disconnected on unmount.
- It is recreated **only** when the *contents* of `attributes` or the value of `maxAttempts` change (the array is compared via a stable JSON key), so inline option objects are fine.
- `onViolation` is read through a ref, so the latest callback is always used without recreating the guard.
- `safeUpdate` and `resetCount` keep the same identity across renders. `safeUpdate` returns `fn`'s result, or `undefined` before mount.
- **Who owns the attributes:** if React re-renders a guarded attribute (for example `disabled={state}`), that change happens outside the gateway and gets reverted. Either leave guarded attributes out of JSX, or change them with `safeUpdate`.
- Types come from `src/useStateGuard.d.ts` (`useStateGuard`, `UseStateGuardResult<E>`, `RefObject<T>`); the hook is generic over the element type.
- The hook imports `./StateGuard.js`, which is CommonJS. Webpack, Vite and similar bundlers handle that interop automatically.

## Angular: `StateGuardDirective` ([src/state-guard.dir.ts](https://github.com/rmsuthar/StateGuard/blob/main/src/state-guard.dir.ts))

Import the standalone directive from `@rsuthar/state-guard-js/angular` in your component's `imports` array.

```html
<button appStateGuard #g="stateGuard"
        [protectedAttributes]="['disabled']" [maxAttempts]="3"
        (violation)="onTamper($event)">Pay</button>
```

```ts
onTamper(v: StateGuardViolation) { /* v.element, v.count, v.attribute, v.attemptedValue, v.restoredValue */ }
unlock() { this.g.update(el => el.removeAttribute('disabled')); }
reset() { this.g.resetCount(); }
```

- Inputs (`protectedAttributes`, default `'all'`; `maxAttempts`, default `3`) are initialized in `ngOnInit` and updated via `ngOnChanges` if changed.
- `(violation)` emits a `StateGuardViolation`, which extends the core `ViolationDetail` with `element` and `count`.
- `update(fn)` and `resetCount()` on the exported directive instance (`#g="stateGuard"`) run the authorized-change gateway and reset the violation counter.
- The same ownership rule applies as for React: don't bind guarded attributes with `[disabled]`. Change them through `update()`.

## Testing note

The repository has no React or Angular toolchain, so the adapters have no automated tests. The core APIs they depend on (`guard`, `exec`, `disconnect`, `resetCount`, the `onViolation` detail) are covered by `tests/state-guard.test.js`.
