// Writes docs/sw.js with a list of the site's files and a fingerprint of each.
// Run `npm run build:sw` after changing anything in docs/. A test checks it.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const docs = new URL('../docs/', import.meta.url);
// The demo is only opened online, so it isn't copied to anyone's device.
const isDemo = (path) => /^(demo\.html|(js|css)\/demo[/.])/.test(path);
const TEXT = ['.html', '.css', '.js', '.svg', '.webmanifest'];

export function buildServiceWorker() {
  const files = readdirSync(docs, { recursive: true }).map((path) => path.replaceAll('\\', '/'))
    .filter((path) => [...TEXT, '.png', '.woff2'].includes(extname(path)) && path !== 'sw.js' && !isDemo(path)).sort();
  const hash = (content) => createHash('sha256').update(content).digest('hex');
  const list = Object.fromEntries(files.map((path) => {
    const content = readFileSync(new URL(path, docs));
    return [path, hash(TEXT.includes(extname(path)) ? content.toString().replaceAll('\r\n', '\n') : content)];
  }));
  const version = hash(JSON.stringify(list)).slice(0, 12);
  return readFileSync(new URL('sw-template.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
    .replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(fileURLToPath(new URL('sw.js', docs)), buildServiceWorker());
  console.log('Wrote docs/sw.js');
}
