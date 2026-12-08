import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/app.js';
import { localStore } from '../src/store.js';

const env = { store: localStore(null), secret: 'x'.repeat(40), setupKey: 'k', secure: false, logError: console.error };
const client = () => {
  let cookie = '';
  return async (method, path, body) => {
    const [p, q] = path.split('?');
    const r = await handle({ method, path: '/api/' + p, query: Object.fromEntries(new URLSearchParams(q)), headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : '' }, env);
    if (r.headers['set-cookie']) cookie = r.headers['set-cookie'].split(';')[0];
    return { status: r.status, data: JSON.parse(r.body) };
  };
};

test('mtiririko mzima', async () => {
  const owner = client(), staff = client();
  const creds = { username: 'boss', name: 'Boss', password: 'password123', business: 'Mbao Ltd' };
  assert.equal((await owner('POST', 'setup', creds)).status, 403);
  assert.equal((await owner('POST', 'setup', { ...creds, setupKey: 'k' })).status, 200);
  assert.equal((await owner('POST', 'setup', { ...creds, setupKey: 'k' })).status, 409);
  await owner('POST', 'users', { username: 'juma', name: 'Juma', password: 'password123', role: 'staff' });
  assert.equal((await staff('POST', 'login', { username: 'juma', password: 'password123' })).status, 200);

  const p = (await owner('POST', 'products', { species: 'Pine', thickness: 2, width: 4, length: 12, retail: 8000, wholesale: 7000, wholesaleMin: 20, cost: 5000, reorder: 5, stock: 30 })).data;
  assert.equal((await staff('GET', 'products')).data[0].cost, undefined);
  assert.equal((await staff('GET', 'report')).status, 403);
  assert.equal((await staff('GET', 'users')).status, 403);

  const cart = (qty, extra) => ({ type: 'retail', method: 'cash', items: [{ product: p.id, qty }], ...extra });
  assert.equal((await staff('POST', 'sales', cart(5, { type: 'wholesale' }))).data.error, 'belowWholesaleMin');
  assert.equal((await staff('POST', 'sales', cart(99))).data.error, 'noStock');
  assert.equal((await staff('POST', 'sales', cart(1, { discount: 4000 }))).data.error, 'discountTooHigh');

  // Mauzo mawili kwa wakati mmoja hayawezi kuzidisha stock
  const both = await Promise.all([staff('POST', 'sales', cart(20)), owner('POST', 'sales', cart(20))]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await owner('GET', 'products')).data[0].stock, 10);

  const c = (await staff('POST', 'customers', { name: 'Asha', creditLimit: 999999 })).data;
  assert.equal(c.creditLimit, 0);
  assert.equal((await staff('POST', 'sales', cart(2, { method: 'credit', customer: c.id }))).data.error, 'creditLimit');
  const credit = (await owner('POST', 'sales', cart(2, { method: 'credit', customer: c.id, paid: 6000 }))).data;
  assert.equal(credit.due, 10000);
  assert.equal((await staff('POST', 'payments', { party: 'customers', id: c.id, amount: 4000, method: 'cash' })).status, 200);
  assert.equal((await owner('GET', 'customers')).data[0].balance, 6000);
  await owner('POST', `sales/${credit.id}/void`, { reason: 'kosa' });
  assert.equal((await owner('GET', 'products')).data[0].stock, 10);

  await owner('POST', 'purchases', { items: [{ product: p.id, qty: 10, cost: 6000 }], paid: 60000 });
  assert.equal((await owner('GET', 'products')).data[0].cost, 5500);
  await owner('POST', 'expenses', { category: 'transport', amount: 1000 });
  const rep = (await owner('GET', 'report')).data;
  assert.equal(rep.net, rep.revenue - rep.cogs - 1000);
  assert.ok(rep.count >= 1);

  const order = (await staff('POST', 'orders', { type: 'retail', customerName: 'Ali', items: [{ product: p.id, qty: 1 }] })).data;
  assert.equal((await staff('POST', 'sales', cart(1, { order: order.id }))).status, 200);
  assert.equal((await staff('POST', 'sales', cart(1, { order: order.id }))).status, 400);

  await owner('PUT', 'users/juma', { active: false });
  assert.equal((await staff('GET', 'dashboard')).status, 401);
  for (let i = 0; i < 5; i++) await staff('POST', 'login', { username: 'boss', password: 'wrong' });
  assert.equal((await staff('POST', 'login', { username: 'boss', password: 'password123' })).data.error, 'locked');
});
