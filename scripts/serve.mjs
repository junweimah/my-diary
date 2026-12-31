// Small local web server for testing: npm start, then open http://localhost:5178
// It uses a pretend Google (docs/js/demo/fake-google.js), so nothing real is touched.
// The demo is at http://localhost:5178/demo
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs', import.meta.url));
const testRoot = fileURLToPath(new URL('../test', import.meta.url));
const port = Number(process.env.PORT) || 5178;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname.replace(/^\/docs\//, '/').replace(/^\/demo$/, '/demo.html'); // test tools import app files by their repo path
    const isFake = pathname.startsWith('/__fake/');
    const folder = isFake ? testRoot : root;
    const file = resolve(folder, `.${decodeURIComponent(pathname.replace('/__fake', ''))}${pathname.endsWith('/') ? 'index.html' : ''}`);
    if (!file.startsWith(folder + sep)) throw new Error('outside site folder');
    let body = await readFile(file);
    if (file.endsWith('index.html')) {
      body = body.toString().replace('<script type="module"', '<script type="module" src="/__fake/fake-browser.mjs"></script>\n  $&');
    }
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
