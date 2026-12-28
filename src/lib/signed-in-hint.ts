/**
 * Inline script string that runs before the first paint. It marks visitors who
 * may be signed in, so they do not see a public page before Clerk loads.
 *
 * `__client_uat` is above 0 after signing in. Clerk's development login can be
 * restored without it, from `__clerk_db_jwt` or a `__clerk_` URL parameter.
 */
export const SIGNED_IN_HINT_SCRIPT = `(function(){try{if(/(?:^|; )(?:__client_uat(?:_[^=]+)?=[1-9]|__session(?:_[^=]+)?=|__clerk_db_jwt)/.test(document.cookie)||location.href.includes("__clerk_"))document.documentElement.dataset.signedIn="";}catch(e){}})();`;
