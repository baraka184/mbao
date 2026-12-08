// Handler moja inayotumika na server ya local na Appwrite Function.
import { readFile } from 'node:fs/promises';
import { routes, Fail, RANK, verify } from './api.js';

const PUBLIC = new URL('../public/', import.meta.url);
const FILES = {
  '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'],
  '/i18n.js': ['i18n.js', 'text/javascript'], '/icon.svg': ['icon.svg', 'image/svg+xml'],
};
const SECURITY = {
  'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
};

export async function handle(request, env) {
  const { method, path, query = {}, headers = {}, body = '' } = request;
  const out = (status, type, text, extra = {}) => ({ status, body: text, headers: { ...SECURITY, 'content-type': `${type}; charset=utf-8`, ...extra } });

  if (!path.startsWith('/api/')) {
    const file = FILES[path];
    if (method !== 'GET' || !file) return out(404, 'text/plain', 'Not found');
    return out(200, file[1], await readFile(new URL(file[0], PUBLIC), 'utf8'), { 'cache-control': 'no-cache' });
  }

  const extra = { 'cache-control': 'no-store' };
  const json = (status, data) => out(status, 'application/json', JSON.stringify(data), extra);
  try {
    const route = path.slice(5);
    const found = routes.find(([m, re]) => m === method && re.test(route));
    if (!found) throw new Fail('notFound', 404);
    const [, pattern, level, handler] = found;

    // CSRF: maombi ya kubadili data lazima yawe JSON (pamoja na cookie ya SameSite=Strict)
    if (method !== 'GET' && !String(headers['content-type'] || '').startsWith('application/json')) throw new Fail('badValue', 415);
    if (body.length > 100_000) throw new Fail('badValue', 413);

    const ctx = {
      store: env.store, secret: env.secret, setupKey: env.setupKey, query,
      params: route.match(pattern).slice(1),
      body: body ? JSON.parse(body) : {},
      user: null,
      setCookie: (token, age) => {
        extra['set-cookie'] = `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${env.secure ? '; Secure' : ''}`;
      },
    };
    const token = /(?:^|;\s*)session=([^;]+)/.exec(headers.cookie || '')?.[1];
    const claim = verify(token, env.secret);
    if (claim) {
      const u = await env.store.get('users', claim.id);
      if (u && u.active && u.version === claim.v) ctx.user = u;
    }
    if (level > 0) {
      if (!ctx.user) throw new Fail('loginRequired', 401);
      if (RANK[ctx.user.role] < level) throw new Fail('forbidden', 403);
    }
    return json(200, await handler(ctx));
  } catch (e) {
    if (e instanceof Fail) return json(e.status, { error: e.message });
    if (e instanceof SyntaxError) return json(400, { error: 'badValue' });
    env.logError?.(e.stack || String(e));
    return json(500, { error: 'server' });
  }
}
