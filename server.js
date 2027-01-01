import http from 'node:http';
import { readFile } from 'node:fs/promises';
const assets = new Map([
  ['/landscape.svg', ['landscape.svg', 'image/svg+xml']],
  ['/classic.html', ['classic.html', 'text/html']],
  ['/classic.css', ['classic.css', 'text/css']],
  ['/chevron.svg', ['chevron.svg', 'image/svg+xml']],
  ...[400, 600, 800].map(w => [`/fonts/aileron-${w}.woff2`, [`fonts/aileron-${w}.woff2`, 'font/woff2']]),
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/model.js', ['model.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
]);
const port = Number(process.env.PORT || 4183);
http.createServer(async (req, res) => {
  const headers = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  };
  const asset = assets.get(new URL(req.url, 'http://localhost').pathname);
  if (!asset || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404, headers); res.end('Not found'); return;
  }
  try {
    const body = await readFile(new URL(asset[0], import.meta.url));
    res.writeHead(200, { ...headers, 'Content-Type': `${asset[1]}; charset=utf-8` });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(500, headers); res.end('Unable to load application');
  }
}).listen(port, '127.0.0.1', () => console.log(`Blueford is ready at http://127.0.0.1:${port}`));
