import { useCallback, useEffect, useRef } from 'react';
import StateGuard from './StateGuard.js';

/**
 * React hook that guards the attributes of the element attached to `elRef`.
 *
 *   const { elRef, safeUpdate } = useStateGuard({ attributes: ['disabled'] });
 *   <button ref={elRef} disabled>Pay</button>
 *   safeUpdate(el => el.removeAttribute('disabled'));
 *
 * The guard is only re-created when `attributes` or `maxAttempts` change;
 * inline option objects and inline `onViolation` callbacks are safe.
 */
function attrsEqual(a, b) {
    if (a === b) return true;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

export function useStateGuard(options = {}) {
    const elRef = useRef(null);
    const guardRef = useRef(null);
    const onViolationRef = useRef(options.onViolation);
    onViolationRef.current = options.onViolation;

    // Stable dependency key for the attribute list (arrays are new every render).
    // Contents are compared first so repeat renders skip re-serialization.
    const attrsCacheRef = useRef(null);
    const cached = attrsCacheRef.current;
    const attrs = options.attributes;
    let attributesKey;
    if (cached && attrsEqual(cached.attrs, attrs)) {
        attributesKey = cached.key;
    } else {
        attributesKey = attrs == null ? '"all"' : JSON.stringify(attrs);
        attrsCacheRef.current = { attrs, key: attributesKey };
    }
    const { maxAttempts } = options;

    useEffect(() => {
        const el = elRef.current;
        if (!el) return undefined;

        const guard = StateGuard.guard(el, {
            attributes: JSON.parse(attributesKey),
            maxAttempts,
            onViolation: (...args) => {
                if (onViolationRef.current) onViolationRef.current(...args);
            }
        });
        guardRef.current = guard;

        return () => {
            guard.disconnect();
            if (guardRef.current === guard) guardRef.current = null;
        };
    }, [attributesKey, maxAttempts]);

    /** Authorized change. Returns fn's result, or undefined before mount. */
    const safeUpdate = useCallback(fn => (guardRef.current ? guardRef.current.exec(fn) : undefined), []);

    /** Reset the violation counter to 0. */
    const resetCount = useCallback(() => {
        if (guardRef.current) guardRef.current.resetCount();
    }, []);

    return { elRef, safeUpdate, resetCount };
}

export default useStateGuard;
