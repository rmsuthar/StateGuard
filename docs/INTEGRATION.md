# Integration

## React
`import { useStateGuard } from '@rsuthar/state-guard-js/react'`. Attach `elRef` to your JSX element and change guarded attributes only through `safeUpdate` (`resetCount()` resets the violation counter).

## Angular
Import the standalone `StateGuardDirective` from `@rsuthar/state-guard-js/angular` (no `angular.json` script entry needed). Export it in your template with `#guard="stateGuard"` to reach `update()` and `resetCount()`, listen to `(violation)` for reports, and change `protectedAttributes`/`maxAttempts` freely — the guard is recreated on input changes.

Details are in the [wiki](wiki/Framework-Integration.md).
