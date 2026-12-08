// Endesha mara moja: huunda database "mbao" na table "records" kwenye project yako.
import { Client, TablesDB } from 'node-appwrite';

const { APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  console.error('Weka APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID na APPWRITE_API_KEY');
  process.exit(1);
}
const api = new TablesDB(new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID).setKey(APPWRITE_API_KEY));
const ids = { databaseId: 'mbao', tableId: 'records' };
const step = async (name, fn) => {
  try { await fn(); console.log('OK  ', name); } catch (e) {
    if (e.code !== 409) throw e;
    console.log('IPO ', name);
  }
};
const ready = async (key) => {
  for (let i = 0; i < 60; i++) {
    const c = await api.getColumn({ ...ids, key });
    if (c.status === 'available') return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Column ${key} haijawa tayari`);
};

await step('database', () => api.create({ databaseId: ids.databaseId, name: 'mbao' }));
// permissions tupu: browser haiwezi kusoma moja kwa moja, ni Function pekee.
await step('table', () => api.createTable({ ...ids, name: 'records', permissions: [] }));
await step('kind', () => api.createVarcharColumn({ ...ids, key: 'kind', size: 32, required: true }));
await step('day', () => api.createVarcharColumn({ ...ids, key: 'day', size: 10, required: false }));
await step('data', () => api.createMediumtextColumn({ ...ids, key: 'data', required: true }));
for (const k of ['kind', 'day', 'data']) await ready(k);
await step('index', () => api.createIndex({ ...ids, key: 'kind_day', type: 'key', columns: ['kind', 'day'] }));
console.log('Tayari.');
