// Server ya kujaribia kwenye kompyuta yako: npm start  ->  http://localhost:3000
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { handle } from './src/app.js';
import { localStore } from './src/store.js';

const env = {
  store: localStore(process.env.DATA_FILE || './data/db.json'),
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  setupKey: process.env.SETUP_KEY || '',
  secure: false,
  logError: console.error,
};
const port = Number(process.env.PORT) || 3000;

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 100_000) { res.writeHead(413).end(); return; }
    chunks.push(c);
  }
  const out = await handle({
    method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams),
    headers: req.headers, body: Buffer.concat(chunks).toString(),
  }, env);
  res.writeHead(out.status, out.headers).end(out.body);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
