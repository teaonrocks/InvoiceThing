/**
 * Inline script string that runs before the first paint. Clerk sets this cookie
 * to 0 when nobody is signed in, so it tells us what to show until Clerk loads.
 */
export const SIGNED_IN_HINT_SCRIPT = `(function(){try{if(/(?:^|; )__client_uat(?:_[^=]+)?=[1-9]/.test(document.cookie))document.documentElement.dataset.signedIn="";}catch(e){}})();`;
