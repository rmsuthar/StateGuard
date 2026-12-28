const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');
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

// Angular harness: transpile the real src/state-guard.dir.ts with the repo's
// own typescript and run it in a vm sandbox with a stubbed @angular/core.
function loadDirective() {
    class EventEmitter {
        constructor() { this.subscribers = []; }
        emit(value) { this.subscribers.forEach(fn => fn(value)); }
        subscribe(fn) { this.subscribers.push(fn); return { unsubscribe: () => {} }; }
    }
    const noDecorator = () => () => {};
    const angularStub = {
        Directive: noDecorator,
        Input: noDecorator,
        Output: noDecorator,
        ElementRef: class {},
        EventEmitter,
        OnInit: class {},
        OnChanges: class {},
        OnDestroy: class {},
        SimpleChanges: class {}
    };
    const tsSrc = fs.readFileSync(path.join(__dirname, '../src/state-guard.dir.ts'), 'utf8');
    const { outputText } = ts.transpileModule(tsSrc, {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2020,
            experimentalDecorators: true,
            esModuleInterop: true
        }
    });
    const mod = { exports: {} };
    const sandboxRequire = name => {
        if (name === '@angular/core') return angularStub;
        if (name === './StateGuard') return StateGuard;
        throw new Error(`unexpected require in state-guard.dir harness: ${name}`);
    };
    vm.runInNewContext(outputText, { require: sandboxRequire, module: mod, exports: mod.exports });
    return mod.exports;
}

describe('Angular adapter (StateGuardDirective)', () => {
    test('guards on init, emits violations, supports update/resetCount, recreates on input change, disconnects on destroy', async () => {
        document.body.innerHTML = '<button id="pay" disabled>Pay</button>';
        const btn = document.body.firstElementChild;
        const { StateGuardDirective } = loadDirective();

        // update() before init is a safe no-op.
        const early = new StateGuardDirective({ nativeElement: btn });
        expect(early.update(() => 'x')).toBe(undefined);

        const dir = new StateGuardDirective({ nativeElement: btn });
        dir.protectedAttributes = ['disabled'];
        dir.maxAttempts = 1;
        const events = [];
        dir.violation.subscribe(e => events.push(e));
        dir.ngOnInit();
        expect(StateGuard.isProtected(btn)).toBe(true);

        btn.removeAttribute('disabled');
        await flush();
        expect(btn.hasAttribute('disabled')).toBe(true);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
            element: btn, count: 1, attribute: 'disabled',
            attemptedValue: null, restoredValue: ''
        });

        // Authorized update persists and returns fn's result.
        expect(dir.update(el => { el.removeAttribute('disabled'); return 'ok'; })).toBe('ok');
        await flush();
        expect(btn.hasAttribute('disabled')).toBe(false);

        // resetCount restarts the threshold.
        dir.resetCount();
        expect(StateGuard.getGuard(btn).count).toBe(0);

        // Input changes recreate the guard with the new settings.
        dir.protectedAttributes = ['class'];
        dir.ngOnChanges({ protectedAttributes: { currentValue: ['class'] } });
        btn.setAttribute('disabled', '');
        btn.setAttribute('class', 'tampered');
        await flush();
        expect(btn.getAttribute('disabled')).toBe(''); // no longer guarded
        expect(btn.hasAttribute('class')).toBe(false); // guarded now, reverted

        dir.ngOnDestroy();
        expect(StateGuard.isProtected(btn)).toBe(false);
    });
});
