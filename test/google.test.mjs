import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../docs/js/google-auth.js';
import { createApi } from '../docs/js/google-api.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';

function setup({ granted = true } = {}) {
  const clients = [];
  const clock = { now: 0 };
  const oauth2 = {
    initTokenClient: (config) => (clients.push(config), { requestAccessToken() {} }),
    hasGrantedAllScopes: () => granted,
  };
  const auth = createAuth({ oauth2, clientId: 'test-client', scope: SCOPE, now: () => clock.now });
  const answer = (index = 0) => clients[index].callback({ access_token: `token-${index}`, expires_in: 3600 });
  return { auth, clients, clock, answer };
}

const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });

test('asks only for the drive.file permission', () => {
  const { auth, clients } = setup();
  auth.signIn();
  assert.equal(clients[0].scope, SCOPE);
});

test('token works after sign-in, then expires a minute early', async () => {
  const { auth, clock, answer } = setup();
  const done = auth.signIn();
  answer();
  await done;
  assert.equal(auth.getToken(), 'token-0');
  clock.now = 3540_000;
  assert.throws(() => auth.getToken(), { code: 'expired' });
});

test('reports a closed popup and a refused permission', async () => {
  const closed = setup();
  const first = closed.auth.signIn();
  closed.clients[0].error_callback({ type: 'popup_closed' });
  await assert.rejects(first, { code: 'popup_closed' });

  const refused = setup({ granted: false });
  const second = refused.auth.signIn();
  refused.answer();
  await assert.rejects(second, { code: 'permission_missing' });
  assert.throws(() => refused.auth.getToken(), { code: 'expired' });
});

test('an answer that arrives after signing out is ignored', async () => {
  const { auth, answer } = setup();
  const done = auth.signIn();
  auth.forget();
  answer();
  await assert.rejects(done, { code: 'replaced' });
  assert.throws(() => auth.getToken(), { code: 'expired' });
});

test('a 401 from Google drops the token', async () => {
  const { auth, answer } = setup();
  const done = auth.signIn();
  answer();
  await done;
  await assert.rejects(createApi({ auth, fetch: reply(401, {}) }).getAccount(), { code: 'expired' });
  assert.throws(() => auth.getToken(), { code: 'expired' });
});

test('tells "Sheets is on" apart from "Sheets is switched off"', async () => {
  const auth = { getToken: () => 'token' };
  await createApi({ auth, fetch: reply(404, { error: { status: 'NOT_FOUND' } }) }).checkSheets();
  const off = { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } };
  await assert.rejects(createApi({ auth, fetch: reply(403, off) }).checkSheets(), { isDisabled: true });
});
