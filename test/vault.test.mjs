import test from 'node:test';
import assert from 'node:assert/strict';
import { createVault } from '../docs/js/vault.js';
import { ACCOUNT, PIN, memoryDb } from './helpers.mjs';

async function setup() {
  const db = memoryDb();
  const clock = { now: 1_000_000 };
  const make = () => createVault({ db, now: () => clock.now, iterations: 1000 });
  const vault = make();
  await vault.setUp(PIN, ACCOUNT);
  return { db, clock, vault, make };
}

test('nothing readable is kept on the device', async () => {
  const { db, vault } = await setup();
  await vault.saveDoc({ key: 'k1', date: '2026-12-13', content: 'made-up secret' });
  await vault.saveData({ entries: [{ title: 'made-up title' }] });
  await vault.savePhoto('p1', new Blob(['made-up photo'], { type: 'image/webp' }));
  const everything = [];
  const collect = (value) => {
    if (value instanceof Uint8Array) everything.push(new TextDecoder('latin1').decode(value));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([key, item]) => { everything.push(key); collect(item); });
    else everything.push(String(value));
  };
  Object.values(db.stores).forEach((store) => [...store].forEach(([key, value]) => { everything.push(key); collect(value); }));
  const text = everything.join('\n');
  for (const secret of ['made-up', '2026-12-13', PIN, ACCOUNT.email, ACCOUNT.id]) assert.ok(!text.includes(secret), secret);
});

test('the right PIN opens saved drafts, a wrong one does not', async () => {
  const { vault, make } = await setup();
  await vault.saveDoc({ key: 'k1', content: '你好 🙂' });
  const later = make();
  assert.equal((await later.unlock('000000')).ok, false);
  assert.equal((await later.unlock(PIN)).ok, true);
  assert.deepEqual(await later.loadDocs(), [{ key: 'k1', content: '你好 🙂' }]);
});

test('wrong PINs are slowed down more each time, even after a reload', async () => {
  const { make, clock } = await setup();
  const waits = [];
  for (let i = 0; i < 5; i++) {
    const { waitMs } = await make().unlock('000000');
    waits.push(waitMs / 1000);
    clock.now += waitMs;
  }
  assert.deepEqual(waits, [0, 0, 30, 60, 300]);
  clock.now -= 1000;
  assert.equal((await make().unlock(PIN)).ok, false, 'even the right PIN must wait');
  clock.now += 1000;
  assert.equal((await make().unlock(PIN)).ok, true);
  assert.equal(await make().waitMs(), 0);
});

test('changing the PIN keeps drafts; resetting it wipes them', async () => {
  const { vault, make } = await setup();
  await vault.saveDoc({ key: 'k1', content: 'draft' });
  assert.equal(await vault.changePin('000000', '135791'), false);
  assert.equal(await vault.changePin(PIN, '135791'), true);
  const later = make();
  assert.equal((await later.unlock(PIN)).ok, false);
  assert.equal((await later.unlock('135791')).ok, true);
  assert.equal((await later.loadDocs()).length, 1);
  await later.setUp(PIN, ACCOUNT);
  assert.equal((await later.loadDocs()).length, 0);
});

test('only the same Google account may reset the PIN', async () => {
  const { vault } = await setup();
  assert.equal(await vault.isSameAccount(ACCOUNT.id), true);
  assert.equal(await vault.isSameAccount('account-2'), false);
});

test('the number of digits is remembered so the PIN can unlock by itself', async () => {
  const { db, vault, make } = await setup();
  assert.equal(await make().pinLength(), 6);
  await vault.changePin(PIN, '13579135');
  assert.equal(await make().pinLength(), 8);
  await db.delete('meta', 'pinLength'); // a device set up before this existed
  assert.equal(await make().pinLength(), 0);
  await make().unlock('13579135');
  assert.equal(await make().pinLength(), 8);
});
