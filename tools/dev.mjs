// Local test server: serves dist/index.html and /api/* from the function (local.db, or Turso if env set).  http://localhost:8890
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import handler from '../netlify/functions/api.mjs';
const PORT = Number(process.env.PORT || 8890);
createServer(async (rq, rs) => {
  if (rq.url.startsWith('/api')) {
    const ch = []; for await (const c of rq) ch.push(c);
    const res = await handler(new Request('http://localhost:' + PORT + rq.url, { method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : Buffer.concat(ch) }));
    rs.writeHead(res.status, Object.fromEntries(res.headers)); return rs.end(Buffer.from(await res.arrayBuffer()));
  }
  rs.writeHead(200, { 'Content-Type': 'text/html' }); rs.end(readFileSync('dist/index.html'));
}).listen(PORT, () => console.log('http://localhost:' + PORT));
