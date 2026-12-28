// Writes a zip file. Nothing is compressed, because photos already are.
import { crc32 } from './import-zip.js';

const MAX_BYTES = 0xffffffff;
const MAX_FILES = 0xffff;
const HAS_UTF8_NAME = 0x0800;

export function createZip({ now = new Date() } = {}) {
  const parts = [];
  const list = [];
  let offset = 0;
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  // The fields that the file's own header and the list at the end have in common.
  function header(signature, start, length, { crc, size, name }) {
    const view = new DataView(new ArrayBuffer(length));
    view.setUint32(0, signature, true);
    [[start, 20], [start + 2, HAS_UTF8_NAME], [start + 4, 0], [start + 6, time], [start + 8, date]].forEach(([at, value]) => view.setUint16(at, value, true));
    [[start + 10, crc], [start + 14, size], [start + 18, size]].forEach(([at, value]) => view.setUint32(at, value, true));
    view.setUint16(start + 22, name.length, true);
    return view;
  }

  return {
    async add(path, blob) {
      const file = { name: new TextEncoder().encode(path), size: blob.size, crc: crc32(new Uint8Array(await blob.arrayBuffer())), offset };
      const total = offset + 30 + file.name.length + file.size;
      if (total > MAX_BYTES - 50_000_000 || list.length >= MAX_FILES) throw new Error('Your diary is too big for one zip file (over 4 GB). Export it without photos, and download the Photos folder from Google Drive.');
      parts.push(header(0x04034b50, 4, 30, file), file.name, blob);
      list.push(file);
      offset = total;
    },
    finish() {
      const index = list.flatMap((file) => {
        const view = header(0x02014b50, 6, 46, file);
        view.setUint16(4, 20, true);
        view.setUint32(42, file.offset, true);
        return [view, file.name];
      });
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, list.length, true);
      end.setUint16(10, list.length, true);
      end.setUint32(12, index.reduce((sum, part) => sum + part.byteLength, 0), true);
      end.setUint32(16, offset, true);
      return new Blob([...parts, ...index, end], { type: 'application/zip' });
    },
  };
}
