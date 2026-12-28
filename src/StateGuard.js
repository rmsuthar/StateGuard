/*!
 * StateGuard.js - proactive DOM attribute protection.
 * MIT License (c) Ravindra M Suthar
 *
 * UMD: exposes `module.exports` under CommonJS / bundlers, otherwise a
 * `StateGuard` global (window.StateGuard in browsers).
 */
(function (root, factory) {
    if (typeof module === 'object' && module && module.exports) {
        module.exports = factory();
    } else {
        root.StateGuard = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const VERSION = '2.4.1';
    const DEFAULT_MAX_ATTEMPTS = 3;

    // Capture native DOM primitives at load time so later prototype overrides
    // cannot disable attribute inspection or reversion.
    const NativeObserver = typeof MutationObserver === 'function' ? MutationObserver : null;
    const elProto = typeof Element === 'function' ? Element.prototype : null;
    const nativeGetAttr = elProto ? elProto.getAttribute : null;
    const nativeSetAttr = elProto ? elProto.setAttribute : null;
    const nativeRemoveAttr = elProto ? elProto.removeAttribute : null;

    /** @type {WeakMap<Element, Guard>} element -> active guard (does not retain detached elements) */
    const registry = new WeakMap();
    /** @type {WeakMap<Node, { obs: MutationObserver, guards: Set<Guard> }>} shared parent observers */
    const parentWatchers = new WeakMap();
    const hasWeakRef = typeof WeakRef === 'function';
    /** @type {Set<WeakRef<Guard>|Guard>} */
    const activeGuards = new Set();
    // Prune entries for guards collected without disconnect(). The callback
    // fires only after the guard is unreachable, so live guards are untouched.
    const hasFinalizationRegistry = typeof FinalizationRegistry === 'function';
    const guardCleanups = hasWeakRef && hasFinalizationRegistry
        ? new FinalizationRegistry(ref => { activeGuards.delete(ref); })
        : null;

    function getAttr(el, name) {
        return nativeGetAttr ? nativeGetAttr.call(el, name) : el.getAttribute(name);
    }

    function setAttr(el, name, value) {
        if (nativeSetAttr) nativeSetAttr.call(el, name, value);
        else el.setAttribute(name, value);
    }

    function removeAttr(el, name) {
        if (nativeRemoveAttr) nativeRemoveAttr.call(el, name);
        else el.removeAttribute(name);
    }

    function normalizeOptions(opt) {
        const o = opt || {};

        const attrs = o.attributes == null ? 'all' : o.attributes;
        if (attrs !== 'all' && !(Array.isArray(attrs) && attrs.every(a => typeof a === 'string' && a.trim().length > 0))) {
            throw new TypeError("StateGuard: 'attributes' must be 'all' or an array of non-empty attribute names");
        }

        const limit = o.maxAttempts == null ? DEFAULT_MAX_ATTEMPTS : Number(o.maxAttempts);
        if (!Number.isFinite(limit) || limit < 0) {
            throw new TypeError("StateGuard: 'maxAttempts' must be a non-negative number");
        }

        if (o.onViolation != null && typeof o.onViolation !== 'function') {
            throw new TypeError("StateGuard: 'onViolation' must be a function");
        }

        if (o.watchParent != null && typeof o.watchParent !== 'boolean') {
            throw new TypeError("StateGuard: 'watchParent' must be a boolean");
        }

        return Object.freeze({
            attrs: attrs === 'all' ? 'all' : Object.freeze(attrs.slice()),
            limit,
            onViolation: o.onViolation || null,
            watchParent: Boolean(o.watchParent),
            token: o.token
        });
    }

    function isElement(x) {
        return !!x && typeof x === 'object' && x.nodeType === 1;
    }

    class Guard {
        #el;
        #attrs;
        #attrSet;
        #limit;
        #callback;
        #watchParent;
        #token;
        #snap;
        #count;
        #lockDepth;
        #active;
        #obs;
        #watchedParent;
        #ref;

        /**
         * @param {Element} el
         * @param {{attributes?: string[]|'all', maxAttempts?: number,
         *          onViolation?: (el: Element, count: number, detail: object) => void}} [opt]
         */
        constructor(el, opt) {
            if (!isElement(el)) {
                throw new TypeError('StateGuard: target must be a DOM Element');
            }
            const Observer = NativeObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
            if (!Observer) {
                throw new Error('StateGuard: MutationObserver is not available in this environment');
            }
            const o = normalizeOptions(opt);
            this.#el = el;
            this.#attrs = o.attrs;
            this.#attrSet = o.attrs === 'all' ? null : new Set(o.attrs);
            this.#limit = o.limit;
            this.#callback = o.onViolation;
            this.#watchParent = o.watchParent;
            this.#token = o.token;
            this.#snap = new Map();
            this.#count = 0;
            this.#lockDepth = 0;
            this.#active = true;
            this.#watchedParent = null;
            this.#ref = null;
            this.#save();
            this.#watch(Observer);
        }

        get el() { return this.#el; }
        get count() { return this.#count; }
        get active() { return this.#active; }

        /** True if changes to `name` are reverted by this guard. */
        isGuarded(name) {
            return this.#attrSet === null || this.#attrSet.has(name);
        }

        /** Record the element's current guarded attributes as the trusted state. */
        #save() {
            this.#snap = new Map();
            const attrs = this.#el.attributes;
            for (let i = 0; i < attrs.length; i++) {
                const a = attrs[i];
                if (this.isGuarded(a.name)) this.#snap.set(a.name, a.value);
            }
        }

        #watch(Observer) {
            const config = { attributes: true };
            if (this.#attrs !== 'all') config.attributeFilter = this.#attrs.slice();
            this.#obs = new Observer(records => this.#handle(records));
            this.#obs.observe(this.#el, config);

            if (this.#watchParent && this.#el.parentNode) {
                const parent = this.#el.parentNode;
                let entry = parentWatchers.get(parent);
                if (!entry) {
                    const guards = new Set();
                    const obs = new Observer(records => {
                        let reverted = false;
                        for (const g of Array.from(guards)) {
                            if (g._onParentRecords(records)) reverted = true;
                        }
                        if (reverted) obs.takeRecords();
                    });
                    obs.observe(parent, { childList: true });
                    entry = { obs, guards };
                    parentWatchers.set(parent, entry);
                }
                entry.guards.add(this);
                this.#watchedParent = parent;
            }
        }

        /** @internal */
        _onParentRecords(records) {
            if (this.#lockDepth > 0 || !this.#active) return false;
            let removed = false;
            let replacement = null;
            let nextSibling = null;
            let parent = null;

            for (const r of records) {
                // Indexed scan: no per-record Array allocation on the hot path.
                let found = false;
                for (let i = 0; i < r.removedNodes.length; i++) {
                    if (r.removedNodes[i] === this.#el) { found = true; break; }
                }
                if (!found) continue;
                removed = true;
                parent = r.target;
                nextSibling = r.nextSibling;
                for (let i = 0; i < r.addedNodes.length; i++) {
                    if (isElement(r.addedNodes[i])) { replacement = r.addedNodes[i]; break; }
                }
                break;
            }
            if (!removed || !parent) return false;

            if (replacement && replacement.parentNode === parent) {
                parent.replaceChild(this.#el, replacement);
            } else if (!this.#el.isConnected) {
                parent.insertBefore(this.#el, nextSibling && nextSibling.parentNode === parent ? nextSibling : null);
            }
            this.#count++;
            this.#notify({
                attribute: 'node',
                attemptedValue: replacement ? replacement.tagName : null,
                restoredValue: this.#el.tagName
            });
            return true;
        }

        #expected(name) {
            return this.#snap.has(name) ? this.#snap.get(name) : null;
        }

        #checkMutation(name) {
            if (!name || !this.isGuarded(name)) return;
            const restoredValue = this.#expected(name);
            const attemptedValue = getAttr(this.#el, name);
            // Already matches the trusted state (e.g. changed and changed back,
            // or a record produced by our own revert) - not a violation.
            if (attemptedValue === restoredValue) return;

            this.#revert(name);
            this.#count++;
            this.#notify({ attribute: name, attemptedValue, restoredValue });
        }

        #handle(records) {
            if (this.#lockDepth > 0 || !this.#active) return;
            if (records.length === 1) {
                this.#checkMutation(records[0].attributeName);
            } else {
                const seen = new Set();
                for (let i = 0; i < records.length; i++) {
                    const name = records[i].attributeName;
                    if (!name || seen.has(name)) continue;
                    seen.add(name);
                    this.#checkMutation(name);
                }
            }
            // Drop the records generated by our own reverts so they are never
            // re-processed (this is what prevents an infinite revert loop).
            this.#obs.takeRecords();
        }

        #notify(detail) {
            if (!this.#callback || this.#count < this.#limit) return;
            try {
                // Frozen only when a callback will actually receive it.
                this.#callback(this.#el, this.#count, Object.freeze(detail));
            } catch (err) {
                // A faulty callback must never disable protection.
                if (typeof console !== 'undefined') console.error('[StateGuard] onViolation threw:', err);
            }
        }

        #revert(name) {
            const value = this.#expected(name);
            if (value === null) removeAttr(this.#el, name);
            else setAttr(this.#el, name, value);
        }

        /** Restore every guarded attribute to the snapshot. */
        #restore() {
            const attrs = this.#el.attributes;
            for (let i = 0; i < attrs.length; i++) {
                const name = attrs[i].name;
                if (this.isGuarded(name) && !this.#snap.has(name)) removeAttr(this.#el, name);
            }
            this.#snap.forEach((value, name) => {
                if (this.isGuarded(name) && getAttr(this.#el, name) !== value) setAttr(this.#el, name, value);
            });
        }

        /**
         * Authorized-change gateway. Runs `fn(el)` synchronously with the guard
         * paused, then adopts the resulting attributes as the new trusted state.
         * If `fn` throws, the changes are rolled back and the error re-thrown;
         * the guard stays active either way.
         */
        exec(fn, token) {
            if (typeof fn !== 'function') throw new TypeError('StateGuard: update callback must be a function');
            if (!this.#active) throw new Error('StateGuard: this guard has been disconnected');
            if (this.#token !== undefined && token !== this.#token) {
                throw new Error('StateGuard: invalid update token');
            }

            const prevSnap = new Map(this.#snap);
            this.#lockDepth++;
            let ok = false;
            try {
                const result = fn(this.#el);
                ok = true;
                if (result && typeof result.then === 'function' && typeof console !== 'undefined') {
                    console.warn('[StateGuard] update callbacks must be synchronous; changes made after an await will be reverted.');
                }
                return result;
            } finally {
                if (ok) {
                    this.#save();
                } else {
                    this.#snap = prevSnap;
                    this.#restore();
                }
                this.#lockDepth--;
                // Our own mutations are authorized: discard their records once the outermost update finishes.
                if (this.#lockDepth === 0) this.#obs.takeRecords();
            }
        }

        /** Reset the violation counter. */
        resetCount() {
            this.#count = 0;
        }

        /** Stop guarding and release the element. */
        disconnect() {
            if (!this.#active) return;
            this.#active = false;
            this.#obs.disconnect();
            if (this.#watchedParent) {
                const entry = parentWatchers.get(this.#watchedParent);
                if (entry) {
                    entry.guards.delete(this);
                    if (entry.guards.size === 0) {
                        entry.obs.disconnect();
                        parentWatchers.delete(this.#watchedParent);
                    }
                }
                this.#watchedParent = null;
            }
            if (registry.get(this.#el) === this) registry.delete(this.#el);
            if (this.#ref) {
                if (guardCleanups) guardCleanups.unregister(this.#ref);
                activeGuards.delete(this.#ref);
                this.#ref = null;
            }
        }

        /** @internal */
        _track(ref) {
            this.#ref = ref;
            activeGuards.add(ref);
            if (guardCleanups) guardCleanups.register(this, ref, ref);
        }
    }

    Object.freeze(Guard.prototype);

    function resolveTargets(target) {
        if (typeof target === 'string') {
            if (typeof document === 'undefined') throw new Error('StateGuard: document is not available in this environment');
            return Array.from(document.querySelectorAll(target));
        }
        if (isElement(target)) return [target];
        if (target && typeof target.length === 'number') return Array.from(target).filter(isElement);
        throw new TypeError('StateGuard: target must be a CSS selector, an Element, or a list of Elements');
    }

    function guard(el, opt) {
        const existing = registry.get(el);
        if (existing) existing.disconnect();
        const g = new Guard(el, opt);
        registry.set(el, g);
        g._track(hasWeakRef ? new WeakRef(g) : g);
        return g;
    }

    return Object.freeze({
        version: VERSION,
        Guard,

        /** Protect every element matched by a selector, Element or list. Returns the guards. */
        protect: (target, opt) => resolveTargets(target).map(el => guard(el, opt)),

        /** Protect a single element and return its guard handle. */
        guard,

        /** Make an authorized change. Returns fn's result, or undefined if `el` is not protected. */
        update: (el, fn, token) => {
            const g = registry.get(el);
            return g ? g.exec(fn, token) : undefined;
        },

        /** Stop protecting the target(s). Returns the number of guards removed. */
        unprotect: target => {
            let n = 0;
            for (const el of resolveTargets(target)) {
                const g = registry.get(el);
                if (g) { g.disconnect(); n++; }
            }
            return n;
        },

        isProtected: el => registry.has(el),

        getGuard: el => registry.get(el),

        /** Disconnect every guard. */
        destruct: () => {
            for (const ref of Array.from(activeGuards)) {
                const g = hasWeakRef ? ref.deref() : ref;
                if (g) g.disconnect();
            }
            activeGuards.clear();
        }
    });
});
