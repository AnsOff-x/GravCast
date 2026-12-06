// Zero-dependency static file server for this folder.
//
// Why it exists: the page loads its province boundaries with a *relative* fetch,
//   fetch('assets/units.geojson')
// and browsers forbid that on a file:// URL (a local page may not read other local files). Everything else
// on the page survives being opened by double-click - Leaflet comes from a CDN, the Civ VI palette is
// inlined in the HTML, the world basemap comes from GitHub - which is exactly why the province layer is
// the only thing that fails with "Province boundaries could not load".
//
//   <node> serve.mjs            # then open the URL it prints
//   PORT=9000 <node> serve.mjs  # if 8080 is taken
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8080);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

createServer(async (request, response) => {
  const started = Date.now();
  try {
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    const requested = decodeURIComponent(url.pathname);
    let file = path.join(here, requested);
    if (!file.startsWith(here)) {
      response.writeHead(403, { 'Content-Type': 'text/plain' }).end('forbidden');
      return;
    }
    const info = await stat(file).catch(() => null);
    if (info && info.isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store' // always serve the file that is on disk right now
    });
    response.end(body);
    console.log(`${request.method} ${requested} -> 200 ${(body.length / 1024).toFixed(1)} KB (${Date.now() - started} ms)`);
  } catch (error) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('not found');
    console.log(`${request.method} ${request.url} -> 404`);
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`serving ${here}`);
  console.log(`open http://127.0.0.1:${port}/alt%20history.html`);
  console.log('leave this window open while you use the map; Ctrl+C stops it');
});
