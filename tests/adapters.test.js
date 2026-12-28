const fs = require('fs');
const path = require('path');
const vm = require('vm');
const StateGuard = require('../src/StateGuard');

const flush = () => new Promise(r => setTimeout(r, 0));

// Minimal synchronous React hooks harness to test src/useStateGuard.js without installing react.
function createReactHarness() {
    let refs = [];
    let refIdx = 0;
    let lastEffect = null;
    let lastDeps = null;
    let cleanup = null;

    const react = {
        useRef: init => {
            if (refIdx >= refs.length) refs.push({ current: init });
            return refs[refIdx++];
        },
        useCallback: fn => fn,
        useEffect: (fn, deps) => {
            const changed = !lastDeps || deps.some((d, i) => d !== lastDeps[i]);
            if (changed) {
                lastEffect = fn;
                lastDeps = deps;
            }
        }
    };

    const src = fs.readFileSync(path.join(__dirname, '../src/useStateGuard.js'), 'utf8')
        .replace(/import\s+\{([^}]+)\}\s+from\s+'react';/, 'const {$1} = __react;')
        .replace(/import\s+StateGuard\s+from\s+'\.\/StateGuard\.js';/, 'const StateGuard = __StateGuard;')
        .replace(/export\s+function\s+useStateGuard/, 'function useStateGuard')
        .replace(/export\s+default\s+useStateGuard;/, 'module.exports = { useStateGuard };');

    const mod = { exports: {} };
    vm.runInNewContext(src, {
        __react: react,
        __StateGuard: StateGuard,
        module: mod,
        exports: mod.exports
    });

    return {
        render(options, el) {
            refIdx = 0;
            lastEffect = null;
            const res = mod.exports.useStateGuard(options);
            if (el) res.elRef.current = el;
            if (lastEffect) {
                if (cleanup) cleanup();
                cleanup = lastEffect() || null;
            }
            return res;
        },
        unmount() {
            if (cleanup) cleanup();
            cleanup = null;
        }
    };
}

afterEach(() => {
    StateGuard.destruct();
});

describe('React adapter (useStateGuard)', () => {
    test('guards element on mount, supports safeUpdate/resetCount, and disconnects on unmount', async () => {
        document.body.innerHTML = '<button id="pay" disabled>Pay</button>';
        const btn = document.body.firstElementChild;
        const harness = createReactHarness();
        const firstCb = jest.fn();

        const hook = harness.render({ attributes: ['disabled'], maxAttempts: 1, onViolation: firstCb }, btn);
        expect(StateGuard.isProtected(btn)).toBe(true);

        btn.removeAttribute('disabled');
        await flush();
        expect(btn.hasAttribute('disabled')).toBe(true);
        expect(firstCb).toHaveBeenCalledTimes(1);

        // Re-rendering with a new inline callback updates the ref without recreating the guard.
        const secondCb = jest.fn();
        harness.render({ attributes: ['disabled'], maxAttempts: 1, onViolation: secondCb }, btn);
        hook.resetCount();
        btn.removeAttribute('disabled');
        await flush();
        expect(firstCb).toHaveBeenCalledTimes(1);
        expect(secondCb).toHaveBeenCalledTimes(1);

        // Authorized update persists.
        hook.safeUpdate(el => el.removeAttribute('disabled'));
        await flush();
        expect(btn.hasAttribute('disabled')).toBe(false);

        harness.unmount();
        expect(StateGuard.isProtected(btn)).toBe(false);
    });
});
