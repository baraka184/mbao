// Hifadhi: kumbukumbu/faili (local) au Appwrite TablesDB (production).
// Kila rekodi: { id, ...data }, imegawanywa kwa "kind". "day" (YYYY-MM-DD) hutumika kuchuja kwa tarehe.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Fail } from './api.js';

const clone = (v) => (v === undefined || v === null ? null : structuredClone(v));
const inRange = (r, { from, to } = {}) => (!from || r.day >= from) && (!to || r.day <= to);

export function localStore(file) {
  let db = null;
  let queue = Promise.resolve();
  const load = async () => {
    if (db) return;
    let text = null;
    if (file) text = await readFile(file, 'utf8').catch((e) => { if (e.code !== 'ENOENT') throw e; return null; });
    db ||= text ? JSON.parse(text) : {};
  };
  const get = async (kind, id) => { await load(); return clone(db[kind]?.[id]); };
  const list = async (kind, range) => { await load(); return Object.values(db[kind] || {}).filter((r) => inRange(r, range)).map(clone); };
  // Transactions zinapangwa foleni moja moja; mabadiliko yanaandikwa tu kama fn imefaulu.
  function tx(fn) {
    const run = queue.then(async () => {
      await load();
      const staged = new Map();
      const t = {
        get: async (k, id) => (staged.has(`${k}/${id}`) ? clone(staged.get(`${k}/${id}`).rec) : get(k, id)),
        put: (k, rec) => staged.set(`${k}/${rec.id}`, { k, id: rec.id, rec: clone(rec) }),
        del: (k, id) => staged.set(`${k}/${id}`, { k, id, rec: null }),
      };
      const out = await fn(t);
      for (const { k, id, rec } of staged.values()) {
        db[k] ||= {};
        if (rec) db[k][id] = rec; else delete db[k][id];
      }
      if (file && staged.size) {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file + '.tmp', JSON.stringify(db));
        await rename(file + '.tmp', file);
      }
      return out;
    });
    queue = run.catch(() => {});
    return run;
  }
  return { get, list, tx };
}

export async function appwriteStore({ endpoint, project, key, databaseId = 'mbao', tableId = 'records' }) {
  const { Client, TablesDB, Query } = await import('node-appwrite');
  const api = new TablesDB(new Client().setEndpoint(endpoint).setProject(project).setKey(key));
  const base = { databaseId, tableId };
  const rowId = (kind, id) => `${kind}.${id}`;
  const decode = (row) => JSON.parse(row.data);

  async function read(kind, id, transactionId) {
    try {
      return decode(await api.getRow({ ...base, rowId: rowId(kind, id), ...(transactionId && { transactionId }) }));
    } catch (e) {
      if (e.code === 404) return null;
      throw e;
    }
  }
  async function list(kind, { from, to } = {}) {
    const out = [];
    let cursor = null;
    for (;;) {
      const queries = [Query.equal('kind', kind), Query.limit(500)];
      if (from) queries.push(Query.greaterThanEqual('day', from));
      if (to) queries.push(Query.lessThanEqual('day', to));
      if (cursor) queries.push(Query.cursorAfter(cursor));
      const { rows } = await api.listRows({ ...base, queries, total: false });
      out.push(...rows.map(decode));
      if (rows.length < 500) return out;
      cursor = rows[rows.length - 1].$id;
    }
  }
  // Appwrite transaction: kama rekodi imebadilishwa na mtu mwingine, commit inakataa (409) na tunarudia.
  async function tx(fn) {
    for (let attempt = 1; ; attempt++) {
      const { $id: transactionId } = await api.createTransaction();
      const seen = new Map();
      const staged = new Map();
      const t = {
        get: async (k, id) => {
          const rid = rowId(k, id);
          if (staged.has(rid)) return clone(staged.get(rid).rec);
          if (!seen.has(rid)) seen.set(rid, await read(k, id, transactionId));
          return clone(seen.get(rid));
        },
        put: (k, rec) => staged.set(rowId(k, rec.id), { k, id: rec.id, rec: clone(rec) }),
        del: (k, id) => staged.set(rowId(k, id), { k, id, rec: null }),
      };
      try {
        // Kinga ya ziada (appwrite/appwrite#14489): kila uandishi "unadai" toleo linalofuata kwa row ID
        // isiyoweza kujirudia, hivyo transactions mbili za wakati mmoja haziwezi zote kufaulu.
        const rev = (await read('meta', 'rev', transactionId))?.n || 0;
        const out = await fn(t);
        if (staged.size) {
          await api.createRow({ ...base, rowId: rowId('lock', rev + 1), data: { kind: 'lock', day: '', data: '{}' }, transactionId });
          seen.set(rowId('meta', 'rev'), rev ? {} : null);
          t.put('meta', { id: 'rev', n: rev + 1 });
        }
        for (const [rid, { k, id, rec }] of staged) {
          const exists = seen.has(rid) ? seen.get(rid) !== null : (await read(k, id, transactionId)) !== null;
          if (!rec) { if (exists) await api.deleteRow({ ...base, rowId: rid, transactionId }); continue; }
          const data = { kind: k, day: rec.day || '', data: JSON.stringify(rec) };
          await api[exists ? 'updateRow' : 'createRow']({ ...base, rowId: rid, data, transactionId });
        }
        await api.updateTransaction({ transactionId, ...(staged.size ? { commit: true } : { rollback: true }) });
        return out;
      } catch (e) {
        await api.updateTransaction({ transactionId, rollback: true }).catch(() => {});
        if (e.code === 409 && !(e instanceof Fail) && attempt < 6) {
          await new Promise((r) => setTimeout(r, 100 * attempt * Math.random()));
          continue;
        }
        throw e;
      }
    }
  }
  return { get: (k, id) => read(k, id), list, tx };
}
