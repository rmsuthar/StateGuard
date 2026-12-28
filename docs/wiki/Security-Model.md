# Security Model & Limitations

## What StateGuard does

- Reverts attribute edits made by hand in DevTools on elements it guards — typically within a microtask, before the user can interact with the tampered state.
- With `watchParent`, reverts removal and replacement of the guarded node itself.
- Lets you detect and report repeated tampering through `onViolation` (see [Violation Reporting Server](Violation-Reporting-Server.md)).
- Gives your own code an atomic authorized-change gateway (`update()`/`exec()`) with rollback on failure, optionally gated by a capability token.
- Resists casual API tampering: the public object and `Guard.prototype` are frozen, state lives in private fields, and native DOM methods are captured at load time so prototype overrides can't blind it.

## What it does not do

Anyone with DevTools open can still bypass it — the hardening raises the cost from a one-liner to deliberate reverse-engineering:

| Bypass | How | Mitigated by |
|---|---|---|
| Use the gateway | `StateGuard.update($0, el => el.disabled = false)` | `token` option (attacker must first read the token from page JS) |
| Kill all guards | `StateGuard.destruct()` or `StateGuard.unprotect('*')` | Nothing — ungated by design (your own teardown needs them) |
| Replace the node | `$0.outerHTML = …` (the new node is unguarded) | `watchParent: true` (direct-parent removals only) |
| Patch the API | Overwrite `StateGuard.update`, `Guard.prototype.exec`, … | `Object.freeze` on the API and prototype |
| Patch DOM natives | Override `Element.prototype.setAttribute`, … | Natives captured at load time (an override installed *before* StateGuard loads still wins) |
| Skip the UI | Call the underlying API with `fetch`/`curl` | Nothing — server must authorize |
| Disable JS / block the script | Browser settings or an extension | Nothing |

Technical limits that follow from the design:

- Only the element's **own attributes** are guarded, plus (with `watchParent`) its presence in its direct parent. Text content, children, moves to another parent, and ancestor removal are not observed.
- `update()` callbacks must be synchronous — anything after an `await` happens outside the gateway and gets reverted.
- Observer delivery is asynchronous (microtask), so there is a brief window where the tampered value is visible before the revert lands.

## Guidance

1. **The server must authorize every action.** Treat StateGuard as UX hardening and a source of telemetry, never as a control.
2. Treat violation reports as low-trust signals, because attackers can forge or suppress them.
3. Be careful about automatic punishments such as forced logout. Browser extensions (translators, accessibility tools, password managers) can change attributes too and trigger violations for legitimate users.
4. Guard the smallest attribute set you need (`attributes: ['disabled']` rather than `'all'`) to reduce false positives from extensions and frameworks.
5. Load StateGuard early so its captured natives are the real ones, and prefer a `Symbol` token kept out of the global scope.
