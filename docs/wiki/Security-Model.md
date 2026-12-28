# Security Model & Limitations

## What StateGuard does

- Reverts attribute edits made by hand in DevTools on elements it guards — typically within a microtask, before the user can interact with the tampered state.
- Lets you detect and report repeated tampering through `onViolation` (see [Violation Reporting Server](Violation-Reporting-Server)).
- Gives your own code an atomic authorized-change gateway (`update()`/`exec()`) with rollback on failure.

## What it does not do

Anyone with DevTools open can bypass it in seconds:

| Bypass | How |
|---|---|
| Use the gateway | `StateGuard.update($0, el => el.disabled = false)` |
| Kill all guards | `StateGuard.destruct()` or `StateGuard.unprotect('*')` |
| Replace the node | `$0.outerHTML = $0.outerHTML.replace('disabled','')` (the new node is unguarded) |
| Skip the UI | Call the underlying API with `fetch`/`curl` |
| Disable JS / block the script | Browser settings or an extension |

Technical limits that follow from the design:

- Only the element's **own attributes** are guarded. Text content, children, and node replacement are not observed.
- `update()` callbacks must be synchronous — anything after an `await` happens outside the gateway and gets reverted.
- Observer delivery is asynchronous (microtask), so there is a brief window where the tampered value is visible before the revert lands.

## Guidance

1. **The server must authorize every action.** Treat StateGuard as UX hardening and a source of telemetry, never as a control.
2. Treat violation reports as low-trust signals, because attackers can forge or suppress them.
3. Be careful about automatic punishments such as forced logout. Browser extensions (translators, accessibility tools, password managers) can change attributes too and trigger violations for legitimate users.
4. Guard the smallest attribute set you need (`attributes: ['disabled']` rather than `'all'`) to reduce false positives from extensions and frameworks.
