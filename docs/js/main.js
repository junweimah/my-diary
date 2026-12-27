import { GOOGLE_CLIENT_ID, GOOGLE_SCOPE } from './config.js';
import { AuthError, createAuth, loadGoogleScript } from './google-auth.js';
import { ApiError, createApi } from './google-api.js';

const $ = (id) => document.getElementById(id);
const signInButton = $('sign-in');

const AUTH_MESSAGES = {
  script_blocked: 'Google sign-in could not load. Check your internet connection or ad blocker, then try again.',
  popup_failed_to_open: 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.',
  popup_closed: 'The Google window closed before sign-in finished. Try again.',
  access_denied: 'Google sign-in was cancelled or not allowed for this account.',
  permission_missing: 'The app needs permission for the Drive files it creates. Try again and allow it.',
  expired: 'Your Google sign-in has expired. Tap Reconnect.',
};

let auth;
let api;
let expiryTimer;

function setStatus(message, isProblem = false) {
  $('status').textContent = message;
  $('status').classList.toggle('problem', isProblem);
}

function describe(error) {
  if (error instanceof AuthError) return AUTH_MESSAGES[error.code] ?? `Google sign-in failed (${error.message}).`;
  if (error instanceof ApiError) {
    return error.isDisabled ? 'Not switched on in Google Cloud' : `Problem (${error.status} ${error.reason})`;
  }
  return 'Could not reach Google. Check your internet connection.';
}

function showSignIn(label) {
  clearTimeout(expiryTimer);
  $('checks').hidden = true;
  signInButton.textContent = label;
  signInButton.disabled = false;
  signInButton.hidden = false;
}

function showExpired() {
  showSignIn('Reconnect');
  setStatus(AUTH_MESSAGES.expired);
}

// Timers can be paused while a phone sleeps, so this also runs on return.
function checkExpiry() {
  if (auth?.expiresAt && Date.now() >= auth.expiresAt) {
    auth.forget();
    showExpired();
  }
}

async function runCheck(id, check) {
  const cell = $(id);
  cell.classList.remove('problem');
  cell.textContent = 'Checking…';
  try {
    cell.textContent = await check();
    return true;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    cell.textContent = describe(error);
    cell.classList.add('problem');
    return false;
  }
}

async function showConnection() {
  signInButton.hidden = true;
  $('checks').hidden = false;
  $('check-account').textContent = '…';
  $('check-expiry').textContent = new Date(auth.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(checkExpiry, auth.expiresAt - Date.now());

  const results = await Promise.all([
    runCheck('check-drive', async () => {
      $('check-account').textContent = await api.getAccount();
      return 'Working';
    }),
    runCheck('check-sheets', async () => {
      await api.checkSheets();
      return 'Working';
    }),
  ]);
  if ($('checks').hidden) return; // signed out while checking
  const allWorking = results.every(Boolean);
  setStatus(allWorking ? 'You are signed in and everything works.' : 'You are signed in, but something needs fixing.', !allWorking);
}

async function start() {
  signInButton.hidden = true;
  setStatus('Loading…');
  try {
    const oauth2 = await loadGoogleScript();
    auth = createAuth({ oauth2, clientId: GOOGLE_CLIENT_ID, scope: GOOGLE_SCOPE });
    api = createApi({ auth });
    showSignIn('Sign in with Google');
    setStatus('Private diary. Sign in to open it.');
  } catch (error) {
    showSignIn('Try again');
    setStatus(describe(error), true);
  }
}

signInButton.addEventListener('click', async () => {
  if (!auth) return start();
  // The button stays usable: if the Google window gets lost, tapping again reopens it.
  const signingIn = auth.signIn();
  setStatus('Waiting for Google…');
  try {
    await signingIn;
    await showConnection();
  } catch (error) {
    if (error.code === 'replaced') return;
    if (error.code === 'expired') return showExpired();
    setStatus(describe(error), true);
  }
});

$('sign-out').addEventListener('click', () => {
  auth.forget();
  $('check-account').textContent = '';
  showSignIn('Sign in with Google');
  setStatus('Signed out of this app on this device.');
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkExpiry();
});

if (window.top !== window.self) {
  // Refuse to run inside another website's page.
  document.body.replaceChildren('Open this app in its own tab.');
} else if (!GOOGLE_CLIENT_ID) {
  setStatus('Setup is not finished: the Google client ID has not been added yet.');
} else {
  start();
}
