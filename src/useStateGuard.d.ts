import type { GuardOptions } from './StateGuard';

export interface RefObject<T> {
    current: T | null;
}

export interface UseStateGuardResult<E extends Element = Element> {
    elRef: RefObject<E>;
    safeUpdate: <R>(fn: (el: E) => R) => R | undefined;
    resetCount: () => void;
}

/**
 * React hook that guards the attributes of the element attached to `elRef`.
 */
export function useStateGuard<E extends Element = Element>(
    options?: GuardOptions<E>
): UseStateGuardResult<E>;

export default useStateGuard;
