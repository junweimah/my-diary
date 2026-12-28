// Builds made-up backups in the old apps' layout. Works in Node and in the browser.
import { crc32 } from '../docs/js/import-zip.js';

const encode = (text) => new TextEncoder().encode(text);
const pack = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());

// Like the old app, leaves the sizes in the first header empty (flag 8).
export async function makeZip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  const add = (list, view) => list.push(new Uint8Array(view.buffer));
  for (const [name, content] of Object.entries(files)) {
    const bytes = typeof content === 'string' ? encode(content) : new Uint8Array(content);
    const packed = await pack(bytes);
    const label = encode(name);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(6, 0x0808, true);
    head.setUint16(8, 8, true);
    head.setUint16(26, label.length, true);
    add(parts, head);
    parts.push(label, packed);
    const after = new DataView(new ArrayBuffer(16));
    [0x08074b50, crc32(bytes), packed.length, bytes.length].forEach((value, i) => after.setUint32(i * 4, value, true));
    add(parts, after);
    const row = new DataView(new ArrayBuffer(46));
    row.setUint32(0, 0x02014b50, true);
    row.setUint16(8, 0x0808, true);
    row.setUint16(10, 8, true);
    [crc32(bytes), packed.length, bytes.length].forEach((value, i) => row.setUint32(16 + i * 4, value, true));
    row.setUint16(28, label.length, true);
    row.setUint32(42, offset, true);
    add(directory, row);
    directory.push(label);
    offset += 30 + label.length + packed.length + 16;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], { type: 'application/zip' });
}

export const malaysia = (date, time = '12:00') => Date.parse(`${date}T${time}:00+08:00`);

export function diaryJson({ date, time, title = '', content = '', photos = [], mood = 'mood_basic_002', folder, created, updated, ...more }) {
  const diaryTime = malaysia(date, time);
  return {
    bookName: 'default', createTime: created ?? diaryTime, updateTime: updated ?? created ?? diaryTime, diaryTime,
    deleted: false, draft: false, folder: folder ?? `default_diary_${diaryTime}`,
    diaryBodyList: [
      { type: 'text', content },
      ...(photos.length ? [{ type: 'image', imageList: photos.map((imageName) => ({ imageName, width: 4, height: 3, mediaInfo: { mimeType: 'image/jpeg', duration: 0 } })) }] : []),
      { type: 'text', content: '' },
    ],
    diaryTitle: { moodEntry: { moodName: mood }, timeText: { content: '' }, titleText: { content: title } },
    stickerList: [], tagList: [], version: 2, ...more,
  };
}

// One zip per entry. `pictures` maps each photo name to its bytes.
export async function diaryZip(entry, pictures = {}) {
  const json = diaryJson({ photos: Object.keys(pictures), ...entry });
  const files = Object.fromEntries(Object.entries(pictures).map(([name, bytes]) => [`pics/${name}`, bytes]));
  return { name: `backup_${json.folder}_2.zip`, blob: await makeZip({ ...files, 'diary.json': JSON.stringify(json) }) };
}

export const diaryTxt = (entries) => entries.map(({ date, title = '', content = '' }) =>
  `\n${date.replaceAll('-', '/')}\n\n${title}\n${content}\n\n\nPowered by MyDiary\n---------------------------------------------\n`).join('');
export const gratitudeCsv = (rows) => `entryDate,entryContent\r\n${rows.map(([date, text]) => `${date},"${text.replaceAll('"', '""')}"`).join('\r\n')}`;

// What the app's file picker hands over.
export const asFile = ({ name, blob }) => ({ name, size: blob.size, blob: async () => blob });
