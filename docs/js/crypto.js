// The PIN is never stored. It is stretched with PBKDF2 into a key that locks a
// random "data key", and the data key encrypts everything kept on the device.
// A wrong PIN simply fails to open the data key.

const ITERATIONS = 600_000;
const { subtle } = globalThis.crypto;
const random = (length) => crypto.getRandomValues(new Uint8Array(length));

async function keyFromPin(pin, salt, iterations) {
  const material = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

const importDataKey = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function encryptBytes(key, bytes) {
  const iv = random(12);
  return { iv, data: new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}

export async function decryptBytes(key, { iv, data }) {
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, key, data));
}

export const encryptJson = (key, value) => encryptBytes(key, new TextEncoder().encode(JSON.stringify(value)));
export const decryptJson = async (key, box) => JSON.parse(new TextDecoder().decode(await decryptBytes(key, box)));

async function lockKey(raw, pin, iterations) {
  const salt = random(16);
  return { iterations, salt, box: await encryptBytes(await keyFromPin(pin, salt, iterations), raw) };
}

async function openRaw(lock, pin) {
  try {
    return await decryptBytes(await keyFromPin(pin, lock.salt, lock.iterations), lock.box);
  } catch {
    return null;
  }
}

export async function createLock(pin, iterations = ITERATIONS) {
  const raw = random(32);
  return { lock: await lockKey(raw, pin, iterations), key: await importDataKey(raw) };
}

export async function openLock(lock, pin) {
  const raw = await openRaw(lock, pin);
  return raw && importDataKey(raw);
}

export async function changeLock(lock, oldPin, newPin) {
  const raw = await openRaw(lock, oldPin);
  return raw && lockKey(raw, newPin, lock.iterations);
}

export async function fingerprint(text, salt) {
  const hash = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${text}`)));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
