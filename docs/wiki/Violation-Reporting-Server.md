# Violation Reporting Server

[server/violation-logger.js](https://github.com/rmsuthar/StateGuard/blob/main/server/violation-logger.js) is an **example** Express endpoint for tamper reports. Neither `express` nor `express-rate-limit` is a dependency of the library, so install them separately.

```bash
npm install express express-rate-limit
node server/violation-logger.js
```

| Env var | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Listen port |
| `STATEGUARD_LOG` | `server/tamper-incidents.log` | Log file path |
| `TRUST_PROXY` | off (`false`) | Passed to `app.set('trust proxy')` so that `req.ip` is correct behind a proxy. Accepts `'true'`, `'false'`, or a numeric hop count |

The module exports `app`. It only starts listening when run directly, so you can mount it or test it with supertest.

## `POST /api/security/violation`

```json
{ "elementId": "pay", "elementTag": "BUTTON", "attribute": "disabled",
  "attempts": 4, "timestamp": "2026-11-23T10:00:00.000Z" }
```

| Response | When |
|---|---|
| `202 {"status":"received"}` | Logged |
| `400 {"status":"invalid", ...}` | Body is not an object, or `attempts` is not a non-negative integer |
| `429 {"status":"rate_limited"}` | More than 30 reports per IP per minute |
| `413` | Body larger than 4 KB |

Each report is written as **one JSON line** with this shape:

```json
{ "receivedAt": "…", "ip": "…", "elementId": "…", "elementTag": "…",
  "attribute": "…", "attempts": 4, "clientTimestamp": "…", "userAgent": "…" }
```

`receivedAt` uses the server clock — the client timestamp is informational only. String fields are truncated (32–512 chars depending on the field) and stripped of control characters, which prevents log injection. If `attempts > 10`, the server also logs a CRITICAL line. That is the place to connect your alerting.

## Tests

`tests/server.test.js` covers the endpoint without installing `express` or `express-rate-limit`: it mocks both modules, invokes the registered `POST` handler directly, and checks `X-Powered-By` disabling, `TRUST_PROXY` parsing, payload validation and log sanitizing, and per-IP rate limiting.

## Production notes

- `app.disable('x-powered-by')` is enabled by default, and rate limiting uses `express-rate-limit` (in-memory, per-process). Use a shared store (such as Redis) when running several instances.
- Add authentication (a session or CSRF token) if you want to link reports to users.
- Cross-origin pages cannot post to it because there is no CORS setup.
- Reports are untrusted client input: attackers can forge, replay or suppress them. Treat them as telemetry, not evidence.
