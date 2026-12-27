// Google sign-in. The access token lives only in this module's memory:
// it is never written to browser storage.

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const EXPIRY_MARGIN_MS = 60_000;

export class AuthError extends Error {
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'AuthError';
    this.code = code;
  }
}

export function loadGoogleScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(window.google.accounts.oauth2);
    script.onerror = () => {
      script.remove();
      reject(new AuthError('script_blocked'));
    };
    document.head.append(script);
  });
}

export function createAuth({ oauth2, clientId, scope, now = Date.now }) {
  let token = null;
  let expiresAt = 0;
  let attempt = 0;

  // Call this soon after a tap or click, or the browser may block the popup.
  function signIn({ hint } = {}) {
    const thisAttempt = ++attempt;
    return new Promise((resolve, reject) => {
      oauth2.initTokenClient({
        client_id: clientId,
        scope,
        prompt: '', // Google asks for approval the first time only
        ...(hint && { login_hint: hint }),
        callback: (response) => {
          // Ignore an answer to an attempt that was replaced or signed out.
          if (thisAttempt !== attempt) return reject(new AuthError('replaced'));
          if (response.error) return reject(new AuthError(response.error, response.error_description));
          if (!oauth2.hasGrantedAllScopes(response, scope)) return reject(new AuthError('permission_missing'));
          token = response.access_token;
          expiresAt = now() + Number(response.expires_in) * 1000 - EXPIRY_MARGIN_MS;
          resolve();
        },
        error_callback: (error) => reject(new AuthError(thisAttempt === attempt ? error.type : 'replaced')),
      }).requestAccessToken();
    });
  }

  function getToken() {
    if (!token || now() >= expiresAt) {
      token = null;
      throw new AuthError('expired');
    }
    return token;
  }

  const hasToken = () => Boolean(token) && now() < expiresAt;

  function forget() {
    attempt++;
    token = null;
    expiresAt = 0;
  }

  return { signIn, getToken, hasToken, forget, get expiresAt() { return expiresAt; } };
}
