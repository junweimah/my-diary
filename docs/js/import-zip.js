// Reads zip files without loading them whole: only the list of contents is read
// up front, and each file inside is unpacked when asked for.

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const DAMAGED = 'The zip file is incomplete or damaged.';
const viewOf = async (blob, start, end) => new DataView(await blob.slice(start, end).arrayBuffer());
const u16 = (view, at) => view.getUint16(at, true);
const u32 = (view, at) => view.getUint32(at, true);
const u64 = (view, at) => Number(view.getBigUint64(at, true));

async function findDirectory(blob) {
  const start = Math.max(0, blob.size - 65_557);
  const tail = await viewOf(blob, start, blob.size);
  let at = tail.byteLength - 22;
  while (at >= 0 && u32(tail, at) !== 0x06054b50) at--;
  if (at < 0) throw new Error(DAMAGED);
  const found = { count: u16(tail, at + 10), size: u32(tail, at + 12), offset: u32(tail, at + 16) };
  if (found.count !== 0xffff && found.size !== 0xffffffff && found.offset !== 0xffffffff) return found;
  // Very large zips keep these numbers in a second, wider record.
  if (at < 20 || u32(tail, at - 20) !== 0x07064b50) return found;
  const wideAt = u64(tail, at - 12);
  const wide = await viewOf(blob, wideAt, wideAt + 56);
  return { count: u64(wide, 32), size: u64(wide, 40), offset: u64(wide, 48) };
}

async function unpack(blob, { method, flags, crc, packedSize, size, offset }) {
  if (flags & 1) throw new Error('The file is locked with a password.');
  const header = await viewOf(blob, offset, offset + 30);
  if (u32(header, 0) !== 0x04034b50) throw new Error(DAMAGED);
  const start = offset + 30 + u16(header, 26) + u16(header, 28);
  let data = blob.slice(start, start + packedSize);
  if (method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  else if (method !== 0) throw new Error('The file is packed in a way this app can\'t read.');
  if (data.size !== size || crc32(new Uint8Array(await data.arrayBuffer())) !== crc) throw new Error('The file is damaged.');
  return data;
}

// Resolves to [{ name, size, blob() }], leaving out folders.
export async function readZip(blob) {
  const { count, size, offset } = await findDirectory(blob);
  const view = await viewOf(blob, offset, offset + size);
  const files = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > view.byteLength || u32(view, at) !== 0x02014b50) throw new Error(DAMAGED);
    const nameLength = u16(view, at + 28);
    const extraLength = u16(view, at + 30);
    const file = {
      flags: u16(view, at + 8), method: u16(view, at + 10), crc: u32(view, at + 16),
      packedSize: u32(view, at + 20), size: u32(view, at + 24), offset: u32(view, at + 42),
    };
    const name = new TextDecoder().decode(new Uint8Array(view.buffer, at + 46, nameLength)).replaceAll('\\', '/');
    const extraEnd = at + 46 + nameLength + extraLength;
    for (let extra = at + 46 + nameLength; extra + 4 <= extraEnd; extra += 4 + u16(view, extra + 2)) {
      if (u16(view, extra) !== 1) continue;
      let next = extra + 4;
      for (const field of ['size', 'packedSize', 'offset']) {
        if (file[field] !== 0xffffffff) continue;
        file[field] = u64(view, next);
        next += 8;
      }
    }
    if (!name.endsWith('/')) files.push({ name, size: file.size, blob: () => unpack(blob, file) });
    at = extraEnd + u16(view, at + 32);
  }
  return files;
}
