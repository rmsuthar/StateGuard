/**
 * @jest-environment node
 */
const fs = require('fs');

jest.mock('express-rate-limit', () => opts => {
    const hits = new Map();
    return (req, res, next) => {
        const count = (hits.get(req.ip) || 0) + 1;
        hits.set(req.ip, count);
        if (count > opts.max) return res.status(429).json(opts.message);
        return next();
    };
}, { virtual: true });

jest.mock('express', () => {
    const routes = {};
    const settings = {};
    const app = {
        disable: jest.fn(),
        set: (k, v) => { settings[k] = v; },
        get: k => settings[k],
        use: jest.fn(),
        post: (path, ...handlers) => { routes[`POST ${path}`] = handlers; },
        listen: jest.fn(),
        _routes: routes
    };
    const express = () => app;
    express.json = () => (_req, _res, next) => next && next();
    return express;
}, { virtual: true });

function runRoute(app, req) {
    const handlers = app._routes['POST /api/security/violation'];
    const res = {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; }
    };
    let idx = 0;
    const next = () => {
        const fn = handlers[idx++];
        if (fn) fn(req, res, next);
    };
    next();
    return res;
}

describe('server/violation-logger.js', () => {
    const origEnv = process.env.TRUST_PROXY;

    afterEach(() => {
        jest.resetModules();
        if (origEnv === undefined) delete process.env.TRUST_PROXY;
        else process.env.TRUST_PROXY = origEnv;
    });

    test('parses TRUST_PROXY env values properly', () => {
        process.env.TRUST_PROXY = 'true';
        const app = require('../server/violation-logger');
        expect(app.disable).toHaveBeenCalledWith('x-powered-by');
        expect(app.get('trust proxy')).toBe(true);

        jest.resetModules();
        process.env.TRUST_PROXY = 'false';
        expect(require('../server/violation-logger').get('trust proxy')).toBe(false);

        jest.resetModules();
        process.env.TRUST_PROXY = '2';
        expect(require('../server/violation-logger').get('trust proxy')).toBe(2);
    });

    test('validates payload and sanitizes control characters in log lines', () => {
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        const appendSpy = jest.spyOn(fs, 'appendFile').mockImplementation((_p, _d, cb) => cb && cb(null));
        const app = require('../server/violation-logger');

        const bad = runRoute(app, { ip: '1.2.3.4', body: { attempts: -1 }, get: () => '' });
        expect(bad.statusCode).toBe(400);

        const ok = runRoute(app, {
            ip: '1.2.3.4',
            body: { elementId: 'pay\nFAKE', elementTag: 'BUTTON', attribute: 'disabled', attempts: 2 },
            get: () => 'TestAgent'
        });
        expect(ok.statusCode).toBe(202);
        expect(appendSpy).toHaveBeenCalledTimes(1);
        const logged = JSON.parse(appendSpy.mock.calls[0][1]);
        expect(logged.elementId).toBe('pay FAKE');
        expect(logged.attempts).toBe(2);
    });

    test('rate-limits excessive requests per IP', () => {
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(fs, 'appendFile').mockImplementation((_p, _d, cb) => cb && cb(null));
        const app = require('../server/violation-logger');

        for (let i = 0; i < 30; i++) {
            const res = runRoute(app, { ip: '9.9.9.9', body: { attempts: 1 }, get: () => '' });
            expect(res.statusCode).toBe(202);
        }
        const limited = runRoute(app, { ip: '9.9.9.9', body: { attempts: 1 }, get: () => '' });
        expect(limited.statusCode).toBe(429);
        expect(limited.body.status).toBe('rate_limited');
    });
});
