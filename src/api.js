import { randomBytes } from 'node:crypto';
import { hashPassword, checkPassword, sign, verify } from './auth.js';

export class Fail extends Error {
  constructor(code, status = 400) { super(code); this.status = status; }
}
const need = (cond, code, status) => { if (!cond) throw new Fail(code, status); };

const RANK = { staff: 1, manager: 2, owner: 3 };
const now = () => new Date().toISOString();
const today = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // Africa/Dar_es_Salaam
const newId = () => Date.now().toString(36) + randomBytes(4).toString('hex'); // herufi <= 18

const str = (v, { max = 120, required = false } = {}) => {
  const s = String(v ?? '').trim().slice(0, max);
  need(!required || s, 'required');
  return s;
};
const num = (v, { min = 0, max = 1e12, int = true } = {}) => {
  const n = Number(v ?? 0);
  need(Number.isFinite(n) && n >= min && n <= max && (!int || Number.isInteger(n)), 'badNumber');
  return n;
};
const oneOf = (v, list) => { need(list.includes(v), 'badValue'); return v; };
const PAY = ['cash', 'mobile', 'bank', 'credit'];

const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, active: u.active });
const record = (extra) => ({ id: newId(), day: today(), at: now(), ...extra });
const audit = (t, user, action, detail = '') => t.put('audit', record({ by: user.name, role: user.role, action, detail }));

async function settings(store) {
  return (await store.get('meta', 'settings')) || {
    id: 'settings', business: 'Duka la Mbao', phone: '', address: '', tin: '', vatRate: 0, staffMaxDiscount: 5,
  };
}
// Mfanyakazi haoni gharama ya manunuzi wala faida.
const hideCost = (user, row) => {
  if (RANK[user.role] >= 2) return row;
  const { cost, ...rest } = row;
  if (rest.items) rest.items = rest.items.map(({ cost: _c, ...i }) => i);
  return rest;
};

// ---------- Rekodi rahisi (bidhaa, wateja, wasambazaji) ----------
const SHAPES = {
  products: (b) => ({
    species: str(b.species, { required: true, max: 60 }),
    grade: str(b.grade, { max: 30 }),
    thickness: num(b.thickness, { int: false, min: 0.1, max: 100 }),
    width: num(b.width, { int: false, min: 0.1, max: 100 }),
    length: num(b.length, { int: false, min: 0.5, max: 100 }),
    treated: Boolean(b.treated),
    retail: num(b.retail), wholesale: num(b.wholesale),
    wholesaleMin: num(b.wholesaleMin, { min: 1 }),
    cost: num(b.cost), reorder: num(b.reorder),
  }),
  customers: (b) => ({
    name: str(b.name, { required: true }), phone: str(b.phone, { max: 30 }), address: str(b.address),
    type: oneOf(b.type || 'retail', ['retail', 'wholesale']), creditLimit: num(b.creditLimit),
  }),
  suppliers: (b) => ({ name: str(b.name, { required: true }), phone: str(b.phone, { max: 30 }), address: str(b.address) }),
};

async function saveEntity({ store, user, body, params: [kind, id] }) {
  const fields = SHAPES[kind](body);
  return store.tx(async (t) => {
    let rec;
    if (id) {
      rec = await t.get(kind, id);
      need(rec, 'notFound', 404);
      // Mfanyakazi hawezi kubadili wateja waliopo (kikomo cha mkopo).
      need(RANK[user.role] >= 2, 'forbidden', 403);
      Object.assign(rec, fields);
    } else {
      rec = { id: newId(), active: true, ...fields };
      if (kind === 'products') rec.stock = num(body.stock);
      else rec.balance = 0;
      if (kind === 'customers' && RANK[user.role] < 2) rec.creditLimit = 0;
      if (kind === 'products' && rec.stock) {
        t.put('movements', record({ product: rec.id, label: label(rec), type: 'opening', qty: rec.stock, by: user.name, note: '' }));
      }
    }
    t.put(kind, rec);
    audit(t, user, `${id ? 'update' : 'create'}:${kind}`, rec.name || label(rec));
    return rec;
  });
}
const label = (p) => `${p.species} ${p.thickness}x${p.width} (${p.length}ft)${p.grade ? ' ' + p.grade : ''}${p.treated ? ' T' : ''}`;

async function setActive({ store, user, body, params: [kind, id] }) {
  return store.tx(async (t) => {
    const rec = await t.get(kind, id);
    need(rec, 'notFound', 404);
    rec.active = Boolean(body.active);
    t.put(kind, rec);
    audit(t, user, `${rec.active ? 'restore' : 'archive'}:${kind}`, rec.name || label(rec));
    return rec;
  });
}

// ---------- Mauzo ----------
function readLines(items) {
  need(Array.isArray(items) && items.length > 0 && items.length <= 40, 'badItems');
  const merged = new Map();
  for (const i of items) {
    const key = str(i.product, { required: true });
    merged.set(key, (merged.get(key) || 0) + num(i.qty, { min: 1, max: 1e6 }));
  }
  return [...merged];
}
// Bei huamuliwa na server, sio browser.
async function priceCart(t, body, user, cfg) {
  const type = oneOf(body.type, ['retail', 'wholesale']);
  const items = [];
  const products = [];
  for (const [pid, qty] of readLines(body.items)) {
    const p = await t.get('products', pid);
    need(p && p.active, 'notFound', 404);
    if (type === 'wholesale') need(qty >= p.wholesaleMin, 'belowWholesaleMin');
    const price = type === 'wholesale' ? p.wholesale : p.retail;
    items.push({ product: p.id, label: label(p), qty, price, cost: p.cost, total: price * qty });
    products.push(p);
  }
  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const discount = num(body.discount, { max: subtotal });
  if (RANK[user.role] < 2) need(discount <= (subtotal * cfg.staffMaxDiscount) / 100, 'discountTooHigh');
  const transport = num(body.transport);
  const total = subtotal - discount + transport;
  // Bei zinajumuisha VAT; tunaonyesha tu kiasi cha VAT kilichomo.
  const vat = Math.round(((subtotal - discount) * cfg.vatRate) / (100 + cfg.vatRate));
  return { type, items, products, subtotal, discount, transport, total, vat };
}
async function nextNumber(t, key, prefix) {
  const c = (await t.get('meta', key)) || { id: key, n: 0 };
  c.n += 1;
  t.put('meta', c);
  return `${prefix}-${String(c.n).padStart(5, '0')}`;
}

async function createSale({ store, user, body }) {
  const cfg = await settings(store);
  const sale = await store.tx(async (t) => {
    const { products, ...cart } = await priceCart(t, body, user, cfg);
    const method = oneOf(body.method, PAY);
    const paid = method === 'credit' ? num(body.paid, { max: cart.total }) : cart.total;
    const due = cart.total - paid;
    let customer = null;
    if (body.customer) {
      customer = await t.get('customers', str(body.customer));
      need(customer && customer.active, 'notFound', 404);
    }
    if (due > 0) {
      need(customer, 'creditNeedsCustomer');
      if (RANK[user.role] < 2) need(customer.balance + due <= customer.creditLimit, 'creditLimit');
      customer.balance += due;
      t.put('customers', customer);
    }
    const rec = record({
      ...cart, method, paid, due, status: 'completed',
      number: await nextNumber(t, 'saleNo', 'RS'),
      customer: customer?.id || '', customerName: customer?.name || str(body.customerName),
      by: user.name, userId: user.id, delivery: body.delivery ? 'pending' : '',
    });
    rec.items.forEach((item, i) => {
      const p = products[i];
      need(p.stock >= item.qty, 'noStock');
      p.stock -= item.qty;
      t.put('products', p);
      t.put('movements', record({ product: p.id, label: item.label, type: 'sale', qty: -item.qty, by: user.name, note: rec.number }));
    });
    if (body.order) {
      const order = await t.get('orders', str(body.order));
      need(order && order.status === 'open', 'badValue');
      order.status = 'sold';
      t.put('orders', order);
    }
    t.put('sales', rec);
    audit(t, user, 'sale', `${rec.number} TSh ${rec.total}`);
    return rec;
  });
  return hideCost(user, sale);
}

async function voidSale({ store, user, body, params: [id] }) {
  const reason = str(body.reason, { required: true });
  return store.tx(async (t) => {
    const sale = await t.get('sales', id);
    need(sale && sale.status === 'completed', 'notFound', 404);
    for (const item of sale.items) {
      const p = await t.get('products', item.product);
      if (!p) continue;
      p.stock += item.qty;
      t.put('products', p);
      t.put('movements', record({ product: p.id, label: item.label, type: 'void', qty: item.qty, by: user.name, note: sale.number }));
    }
    if (sale.due > 0) {
      const c = await t.get('customers', sale.customer);
      if (c) { c.balance -= sale.due; t.put('customers', c); }
    }
    Object.assign(sale, { status: 'void', voidReason: reason, voidBy: user.name });
    t.put('sales', sale);
    audit(t, user, 'void', `${sale.number}: ${reason}`);
    return sale;
  });
}

async function setDelivery({ store, user, body, params: [id] }) {
  return store.tx(async (t) => {
    const sale = await t.get('sales', id);
    need(sale && sale.delivery && sale.status === 'completed', 'notFound', 404);
    sale.delivery = oneOf(body.delivery, ['pending', 'delivered']);
    t.put('sales', sale);
    audit(t, user, 'delivery', sale.number);
    return hideCost(user, sale);
  });
}

// ---------- Oda / Proforma ----------
async function createOrder({ store, user, body }) {
  const cfg = await settings(store);
  const order = await store.tx(async (t) => {
    const { products: _p, ...cart } = await priceCart(t, body, user, cfg);
    const customer = body.customer ? await t.get('customers', str(body.customer)) : null;
    const rec = record({
      ...cart, status: 'open', number: await nextNumber(t, 'orderNo', 'PF'),
      customer: customer?.id || '', customerName: customer?.name || str(body.customerName, { required: true }), by: user.name,
    });
    t.put('orders', rec);
    audit(t, user, 'order', rec.number);
    return rec;
  });
  return hideCost(user, order);
}
async function cancelOrder({ store, user, params: [id] }) {
  return store.tx(async (t) => {
    const o = await t.get('orders', id);
    need(o && o.status === 'open', 'notFound', 404);
    o.status = 'cancelled';
    t.put('orders', o);
    audit(t, user, 'order:cancel', o.number);
    return hideCost(user, o);
  });
}

// ---------- Stock, manunuzi, malipo, matumizi ----------
async function createPurchase({ store, user, body }) {
  const lines = body.items;
  need(Array.isArray(lines) && lines.length > 0 && lines.length <= 40, 'badItems');
  need(new Set(lines.map((l) => l.product)).size === lines.length, 'duplicateItem');
  return store.tx(async (t) => {
    const supplier = body.supplier ? await t.get('suppliers', str(body.supplier)) : null;
    const items = [];
    for (const l of lines) {
      const p = await t.get('products', str(l.product));
      need(p, 'notFound', 404);
      const qty = num(l.qty, { min: 1, max: 1e6 });
      const cost = num(l.cost);
      // Gharama ya wastani (weighted average)
      p.cost = Math.round((p.stock * p.cost + qty * cost) / (p.stock + qty));
      p.stock += qty;
      t.put('products', p);
      t.put('movements', record({ product: p.id, label: label(p), type: 'purchase', qty, by: user.name, note: supplier?.name || '' }));
      items.push({ product: p.id, label: label(p), qty, cost, total: qty * cost });
    }
    const total = items.reduce((s, i) => s + i.total, 0);
    const paid = num(body.paid, { max: total });
    if (total > paid) {
      need(supplier, 'creditNeedsSupplier');
      supplier.balance += total - paid;
      t.put('suppliers', supplier);
    }
    const rec = record({ items, total, paid, supplier: supplier?.id || '', supplierName: supplier?.name || '', permit: str(body.permit), by: user.name });
    t.put('purchases', rec);
    audit(t, user, 'purchase', `${rec.supplierName} TSh ${total}`);
    return rec;
  });
}

async function adjustStock({ store, user, body }) {
  const qty = num(body.qty, { min: -1e6, max: 1e6 });
  need(qty !== 0, 'badNumber');
  const note = str(body.note, { required: true });
  return store.tx(async (t) => {
    const p = await t.get('products', str(body.product));
    need(p, 'notFound', 404);
    need(p.stock + qty >= 0, 'noStock');
    p.stock += qty;
    t.put('products', p);
    t.put('movements', record({ product: p.id, label: label(p), type: 'adjust', qty, by: user.name, note }));
    audit(t, user, 'adjust', `${label(p)} ${qty}: ${note}`);
    return p;
  });
}

async function createPayment({ store, user, body }) {
  const party = oneOf(body.party, ['customers', 'suppliers']);
  if (party === 'suppliers') need(RANK[user.role] >= 2, 'forbidden', 403);
  const amount = num(body.amount, { min: 1 });
  return store.tx(async (t) => {
    const who = await t.get(party, str(body.id));
    need(who, 'notFound', 404);
    need(amount <= who.balance, 'overPayment');
    who.balance -= amount;
    t.put(party, who);
    const rec = record({ party, partyId: who.id, name: who.name, amount, method: oneOf(body.method, ['cash', 'mobile', 'bank']), by: user.name });
    t.put('payments', rec);
    audit(t, user, `payment:${party}`, `${who.name} TSh ${amount}`);
    return rec;
  });
}

async function createExpense({ store, user, body }) {
  return store.tx(async (t) => {
    const rec = record({
      category: oneOf(body.category, ['transport', 'wages', 'rent', 'power', 'sawing', 'treatment', 'fees', 'other']),
      amount: num(body.amount, { min: 1 }), note: str(body.note, { max: 200 }), by: user.name,
    });
    t.put('expenses', rec);
    audit(t, user, 'expense', `${rec.category} TSh ${rec.amount}`);
    return rec;
  });
}
async function deleteExpense({ store, user, params: [id] }) {
  return store.tx(async (t) => {
    const e = await t.get('expenses', id);
    need(e, 'notFound', 404);
    t.del('expenses', id);
    audit(t, user, 'expense:delete', `${e.category} TSh ${e.amount}`);
    return { ok: true };
  });
}

// ---------- Orodha, dashboard, ripoti ----------
const range = (query) => {
  const ok = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : null);
  return { from: ok(query.from) || today().slice(0, 8) + '01', to: ok(query.to) || today() };
};
const newest = (rows) => rows.sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1));
const sum = (rows, f) => rows.reduce((s, r) => s + f(r), 0);

async function listKind({ store, user, query, params: [kind] }) {
  const level = { products: 1, customers: 1, sales: 1, orders: 1, suppliers: 2, purchases: 2, movements: 2, expenses: 2, payments: 2, audit: 3 }[kind];
  need(level, 'notFound', 404);
  need(RANK[user.role] >= level, 'forbidden', 403);
  const master = ['products', 'customers', 'suppliers'].includes(kind);
  let rows = await store.list(kind, master || kind === 'orders' ? {} : range(query));
  if (kind === 'sales' && user.role === 'staff') rows = rows.filter((r) => r.userId === user.id);
  const sorted = master ? rows.sort((a, b) => (a.name || label(a)).localeCompare(b.name || label(b))) : newest(rows);
  return sorted.map((r) => hideCost(user, r));
}

async function dashboard({ store, user }) {
  const from = new Date(Date.now() + 3 * 3600e3 - 6 * 86400e3).toISOString().slice(0, 10);
  const [sales, products, customers] = await Promise.all([store.list('sales', { from }), store.list('products'), store.list('customers')]);
  const mine = sales.filter((s) => s.status === 'completed' && (user.role !== 'staff' || s.userId === user.id));
  const todays = mine.filter((s) => s.day === today());
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(from) + i * 86400e3).toISOString().slice(0, 10));
  const out = {
    todayTotal: sum(todays, (s) => s.total), todayCount: todays.length,
    week: days.map((day) => ({ day, total: sum(mine.filter((s) => s.day === day), (s) => s.total) })),
    lowStock: products.filter((p) => p.active && p.stock <= p.reorder).map((p) => ({ label: label(p), stock: p.stock, reorder: p.reorder })),
    pendingDeliveries: sales.filter((s) => s.delivery === 'pending' && s.status === 'completed').length,
    debts: sum(customers, (c) => c.balance),
  };
  if (RANK[user.role] >= 2) {
    out.stockValue = sum(products, (p) => p.stock * p.cost);
    out.todayProfit = sum(todays, (s) => s.subtotal - s.discount - s.vat - sum(s.items, (i) => i.cost * i.qty));
  }
  return out;
}

async function report({ store, query }) {
  const r = range(query);
  const [all, expenses, customers, suppliers] = await Promise.all([
    store.list('sales', r), store.list('expenses', r), store.list('customers'), store.list('suppliers'),
  ]);
  const sales = all.filter((s) => s.status === 'completed');
  const group = (rows, keyOf, valueOf) => {
    const m = new Map();
    for (const row of rows) {
      const k = keyOf(row);
      const g = m.get(k) || { name: k, qty: 0, total: 0 };
      const v = valueOf(row);
      g.qty += v.qty; g.total += v.total;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  };
  const revenue = sum(sales, (s) => s.total - s.vat);
  const cogs = sum(sales, (s) => sum(s.items, (i) => i.cost * i.qty));
  const spent = sum(expenses, (e) => e.amount);
  const one = (s) => ({ qty: 1, total: s.total });
  return {
    ...r, count: sales.length, revenue, vat: sum(sales, (s) => s.vat), cogs, gross: revenue - cogs,
    expenses: spent, net: revenue - cogs - spent,
    byType: group(sales, (s) => s.type, one),
    byMethod: group(sales, (s) => s.method, one),
    byStaff: group(sales, (s) => s.by, one),
    byProduct: group(sales.flatMap((s) => s.items), (i) => i.label, (i) => ({ qty: i.qty, total: i.total })),
    byExpense: group(expenses, (e) => e.category, (e) => ({ qty: 1, total: e.amount })),
    debtors: customers.filter((c) => c.balance > 0).map((c) => ({ name: c.name, phone: c.phone, total: c.balance })),
    creditors: suppliers.filter((c) => c.balance > 0).map((c) => ({ name: c.name, phone: c.phone, total: c.balance })),
  };
}

// ---------- Watumiaji na mipangilio ----------
const username = (v) => {
  const u = str(v, { required: true, max: 20 }).toLowerCase();
  need(/^[a-z0-9_]{3,20}$/.test(u), 'badUsername');
  return u;
};
const password = (v) => { need(typeof v === 'string' && v.length >= 8 && v.length <= 100, 'weakPassword'); return v; };

function session(ctx, user) {
  const token = sign({ id: user.id, v: user.version, exp: Date.now() + 12 * 3600e3 }, ctx.secret);
  ctx.setCookie(token, 12 * 3600);
}
const newUser = (b, role) => {
  const u = username(b.username);
  return { id: u, username: u, name: str(b.name, { required: true }), role, active: true, version: 1, fails: 0, lockedUntil: 0, password: hashPassword(password(b.password)) };
};

async function status(ctx) {
  const done = await ctx.store.get('meta', 'setup');
  return { needsSetup: !done, needsKey: Boolean(ctx.setupKey), user: ctx.user ? publicUser(ctx.user) : null, settings: ctx.user ? await settings(ctx.store) : null };
}
async function setup(ctx) {
  const { store, body } = ctx;
  if (ctx.setupKey) need(body.setupKey === ctx.setupKey, 'badSetupKey', 403);
  const owner = newUser(body, 'owner');
  const business = str(body.business, { required: true });
  const cfg = await settings(store);
  await store.tx(async (t) => {
    need(!(await t.get('meta', 'setup')), 'alreadySetup', 409);
    t.put('meta', { id: 'setup', at: now() });
    t.put('meta', { ...cfg, business });
    t.put('users', owner);
  });
  session(ctx, owner);
  return publicUser(owner);
}
async function login(ctx) {
  const name = username(ctx.body.username);
  const result = await ctx.store.tx(async (t) => {
    const u = await t.get('users', name);
    if (!u || !u.active) return { error: 'badLogin' };
    if (u.lockedUntil > Date.now()) return { error: 'locked' };
    if (!checkPassword(String(ctx.body.password || ''), u.password)) {
      u.fails += 1;
      if (u.fails >= 5) { u.fails = 0; u.lockedUntil = Date.now() + 5 * 60e3; }
      t.put('users', u);
      return { error: 'badLogin' };
    }
    if (u.fails) { u.fails = 0; t.put('users', u); }
    return { u };
  });
  need(!result.error, result.error, 401);
  session(ctx, result.u);
  return publicUser(result.u);
}
const logout = (ctx) => { ctx.setCookie('', 0); return { ok: true }; };

async function changePassword(ctx) {
  const next = password(ctx.body.next);
  need(checkPassword(String(ctx.body.current || ''), ctx.user.password), 'badPassword');
  const u = { ...ctx.user, password: hashPassword(next), version: ctx.user.version + 1 };
  await ctx.store.tx(async (t) => { t.put('users', u); audit(t, u, 'password'); });
  session(ctx, u);
  return { ok: true };
}
const listUsers = async ({ store }) => (await store.list('users')).map(publicUser);
async function createUser({ store, user, body }) {
  const u = newUser(body, oneOf(body.role, ['manager', 'staff']));
  await store.tx(async (t) => {
    need(!(await t.get('users', u.id)), 'userExists', 409);
    t.put('users', u);
    audit(t, user, 'create:user', `${u.username} (${u.role})`);
  });
  return publicUser(u);
}
async function updateUser({ store, user, body, params: [id] }) {
  return store.tx(async (t) => {
    const u = await t.get('users', id);
    need(u && u.role !== 'owner', 'notFound', 404);
    if (body.role !== undefined) u.role = oneOf(body.role, ['manager', 'staff']);
    if (body.name !== undefined) u.name = str(body.name, { required: true });
    if (body.active !== undefined) u.active = Boolean(body.active);
    if (body.password) u.password = hashPassword(password(body.password));
    u.version += 1; // anatolewa kwenye session zake zote
    u.fails = 0; u.lockedUntil = 0;
    t.put('users', u);
    audit(t, user, 'update:user', u.username);
    return publicUser(u);
  });
}
async function saveSettings({ store, user, body }) {
  const next = {
    id: 'settings', business: str(body.business, { required: true }), phone: str(body.phone, { max: 30 }),
    address: str(body.address), tin: str(body.tin, { max: 30 }),
    vatRate: num(body.vatRate, { max: 30, int: false }), staffMaxDiscount: num(body.staffMaxDiscount, { max: 100, int: false }),
  };
  await store.tx(async (t) => { t.put('meta', next); audit(t, user, 'settings'); });
  return next;
}
async function backup({ store }) {
  const kinds = ['products', 'customers', 'suppliers', 'sales', 'orders', 'purchases', 'movements', 'expenses', 'payments', 'audit'];
  const out = { exportedAt: now(), settings: await settings(store), users: await listUsers({ store }) };
  for (const k of kinds) out[k] = await store.list(k);
  return out;
}

// [method, pattern, kiwango cha chini (0 = bila login), handler]
export const routes = [
  ['GET', /^status$/, 0, status],
  ['POST', /^setup$/, 0, setup],
  ['POST', /^login$/, 0, login],
  ['POST', /^logout$/, 0, logout],
  ['POST', /^password$/, 1, changePassword],
  ['GET', /^dashboard$/, 1, dashboard],
  ['GET', /^report$/, 2, report],
  ['GET', /^users$/, 3, listUsers],
  ['POST', /^users$/, 3, createUser],
  ['PUT', /^users\/([a-z0-9_]+)$/, 3, updateUser],
  ['PUT', /^settings$/, 3, saveSettings],
  ['GET', /^backup$/, 3, backup],
  ['POST', /^(products|suppliers)$/, 2, saveEntity],
  ['POST', /^(customers)$/, 1, saveEntity],
  ['PUT', /^(products|customers|suppliers)\/(\w+)$/, 2, saveEntity],
  ['POST', /^(products|customers|suppliers)\/(\w+)\/active$/, 2, setActive],
  ['POST', /^sales$/, 1, createSale],
  ['POST', /^sales\/(\w+)\/void$/, 2, voidSale],
  ['POST', /^sales\/(\w+)\/delivery$/, 1, setDelivery],
  ['POST', /^orders$/, 1, createOrder],
  ['POST', /^orders\/(\w+)\/cancel$/, 1, cancelOrder],
  ['POST', /^purchases$/, 2, createPurchase],
  ['POST', /^adjustments$/, 2, adjustStock],
  ['POST', /^payments$/, 1, createPayment],
  ['POST', /^expenses$/, 2, createExpense],
  ['POST', /^expenses\/(\w+)\/delete$/, 2, deleteExpense],
  ['GET', /^(\w+)$/, 1, listKind],
];
export { RANK, verify };
