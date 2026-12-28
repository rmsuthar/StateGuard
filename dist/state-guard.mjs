import StateGuard from './state-guard.min.js';

export default StateGuard;
export const {
    version,
    Guard,
    protect,
    guard,
    update,
    unprotect,
    isProtected,
    getGuard,
    destruct
} = StateGuard;
