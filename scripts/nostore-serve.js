// Verification helper: static server with Cache-Control: no-store, so the
// headless browser never serves a stale index.html mid-verification.
// Usage: node scripts/nostore-serve.js [port]  (repo root only)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const port = Number(process.argv[2] ?? 8124);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = path.normalize(path.join(root, url.pathname));
    if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    const body = await readFile(p);
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] ?? 'text/plain', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    res.end('404');
  }
}).listen(port, () => console.log(`no-store serving ${root} on :${port}`));
