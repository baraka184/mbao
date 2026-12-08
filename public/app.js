import { t, lang, theme, toggleLang, toggleTheme } from './i18n.js';

// ---------- Msaidizi wa DOM (maandishi huwekwa kama text, hakuna innerHTML) ----------
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v != null) {
      if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    }
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
const $root = document.getElementById('root');
let me = null, cfg = null, page = 'dashboard', pendingOrder = null;
const isMgr = () => me.role !== 'staff';

const money = (n) => `TSh ${Math.round(n || 0).toLocaleString('en-US')}`;
const when = (iso) => new Date(iso).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'short', timeStyle: 'short' });
const today = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const label = (p) => `${p.species} ${p.thickness}x${p.width} (${p.length}ft)${p.grade ? ' ' + p.grade : ''}${p.treated ? ' T' : ''}`;

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3000);
}
async function api(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) {
    if (data.error === 'loginRequired') start();
    throw new Error(t('e_' + data.error));
  }
  return data;
}
const run = (fn) => async (e) => {
  e?.preventDefault();
  const btn = e?.submitter || e?.currentTarget;
  if (btn?.disabled) return;
  if (btn && 'disabled' in btn) btn.disabled = true;
  try { await fn(e); } catch (err) { toast(err.message); } finally { if (btn && 'disabled' in btn) btn.disabled = false; }
};

// ---------- Vipengele ----------
const button = (key, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick: run(onclick) }, t(key));
const card = (title, ...body) => h('section', { class: 'card' }, title && h('h2', {}, title), body);
const stat = (key, value) => h('div', { class: 'stat' }, h('span', {}, t(key)), h('b', {}, value));
const tag = (key, cls = '') => h('span', { class: 'tag ' + cls }, t(key));
function table(cols, rows) {
  if (!rows.length) return h('div', { class: 'empty' }, t('nothing'));
  return h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, cols.map(([head, , cls]) => h('th', { class: cls }, head)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, cols.map(([, cell, cls]) => h('td', { class: cls }, cell(r))))))));
}
// Jedwali lenye utafutaji
function searchable(cols, rows, textOf) {
  const box = h('div', {}, table(cols, rows));
  const search = h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), oninput: () => {
    const q = search.value.toLowerCase();
    box.replaceChildren(table(cols, rows.filter((r) => textOf(r).toLowerCase().includes(q))));
  } });
  return h('div', {}, search, box);
}
// field: { name, label, type, options:[[value,text]], value, required }
function field(f) {
  let input;
  if (f.options) input = h('select', { name: f.name }, f.options.map(([v, text]) => h('option', { value: v, selected: v === f.value }, text)));
  else if (f.type === 'checkbox') input = h('input', { type: 'checkbox', name: f.name, checked: !!f.value });
  else input = h('input', { name: f.name, type: f.type || 'text', value: f.value ?? '', required: f.required, step: f.type === 'number' ? 'any' : null, autocomplete: f.type === 'password' ? 'new-password' : 'off' });
  return h('label', {}, t(f.label || f.name), input);
}
const values = (form) => {
  const out = Object.fromEntries(new FormData(form));
  form.querySelectorAll('input[type=checkbox]').forEach((c) => { out[c.name] = c.checked; });
  return out;
};
function modal(title, ...body) {
  const d = h('dialog', {}, title && h('h2', {}, title), body);
  d.addEventListener('close', () => { d.remove(); document.body.classList.remove('printing'); });
  document.body.append(d);
  d.showModal();
  return d;
}
function formModal(title, fields, submit) {
  const d = modal(title, h('form', { onsubmit: run(async (e) => {
    await submit(values(e.target));
    d.close();
    toast(t('saved'));
    await render();
  }) }, h('div', { class: 'form' }, fields.map(field)),
    h('p', { class: 'actions' }, button('cancel', () => d.close()), h('button', { class: 'primary' }, t('save')))));
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Zuia "CSV injection" kwenye Excel
const csv = (rows) => '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/^(?=[=+\-@])(?!-?\d+(\.\d+)?$)/, "'").replaceAll('"', '""')}"`).join(',')).join('\n');

function dateFilter(state, reload) {
  return h('form', { class: 'form card noprint', onsubmit: run(async (e) => { Object.assign(state, values(e.target)); await reload(); }) },
    field({ name: 'from', type: 'date', value: state.from }), field({ name: 'to', type: 'date', value: state.to }), h('button', {}, t('filter')));
}
// Ukurasa wenye chujio la tarehe
async function ranged(draw) {
  const state = { from: today().slice(0, 8) + '01', to: today() };
  const out = h('div');
  const reload = async () => out.replaceChildren(...[await draw(`?from=${state.from}&to=${state.to}`, reload, state)].flat());
  await reload();
  return [dateFilter(state, reload), out];
}

function showDocument(doc, kind) {
  const line = (k, v) => h('tr', {}, h('td', {}, t(k)), h('td', { class: 'n' }, money(v)));
  document.body.classList.add('printing');
  const d = modal(null, h('div', { class: 'receipt' },
    h('h2', {}, cfg.business),
    h('div', { class: 'center' }, [cfg.address, cfg.phone, cfg.tin && `TIN: ${cfg.tin}`].filter(Boolean).join(' · ')),
    h('p', { class: 'center' }, `${t(kind)} ${doc.number} · ${when(doc.at)}`, h('br'), `${doc.customerName || t('walkin')} · ${t(doc.type)} · ${t('by')}: ${doc.by}`),
    doc.status === 'void' && h('p', { class: 'center' }, tag('voided', 'bad')),
    table([[t('product'), (i) => `${i.label} × ${i.qty} @ ${i.price.toLocaleString('en-US')}`], [t('amount'), (i) => money(i.total), 'n']], doc.items),
    h('table', {}, h('tbody', {}, line('subtotal', doc.subtotal), doc.discount > 0 && line('discount', doc.discount),
      doc.transport > 0 && line('transport', doc.transport), line('total', doc.total), doc.vat > 0 && line('vat', doc.vat),
      kind === 'receipt' && [line('paid', doc.paid), doc.due > 0 && line('due', doc.due)])),
    h('p', { class: 'center' }, t('thanks'))),
    h('p', { class: 'actions noprint' }, button('close', () => d.close()), button('print', () => window.print(), 'primary')));
}

// ---------- Kurasa ----------
const PAGES = {
  async dashboard() {
    const d = await api('dashboard');
    const max = Math.max(1, ...d.week.map((x) => x.total));
    return [
      h('div', { class: 'stats' }, stat('todaySales', money(d.todayTotal)), stat('todayCount', d.todayCount),
        isMgr() && [stat('todayProfit', money(d.todayProfit)), stat('stockValue', money(d.stockValue))],
        stat('debts', money(d.debts)), stat('pendingDeliveries', d.pendingDeliveries)),
      h('div', { class: 'cols' },
        card(t('week'), h('div', { class: 'chart' }, d.week.map((x) => h('div', { title: money(x.total) },
          h('span', {}, x.total ? Intl.NumberFormat('en', { notation: 'compact' }).format(x.total) : ''),
          h('i', { style: `height:${(x.total / max) * 80}%` }), h('span', {}, x.day.slice(8))))) ),
        card(t('lowStock'), table([[t('product'), (r) => r.label], [t('stock'), (r) => h('span', { class: 'tag bad' }, r.stock), 'n']], d.lowStock))),
    ];
  },

  async pos() {
    const [products, customers] = await Promise.all([api('products'), api('customers')]);
    const order = pendingOrder;
    pendingOrder = null;
    const cart = new Map((order?.items || []).map((i) => [i.product, i.qty]));
    const byId = new Map(products.map((p) => [p.id, p]));
    const form = h('form', { class: 'card' });
    const grid = h('div', { class: 'products' });
    const lines = h('div');
    const totalEl = h('span');
    const type = () => form.elements.type.value;
    const priceOf = (p) => (type() === 'wholesale' ? p.wholesale : p.retail);

    const sync = () => {
      let sub = 0;
      for (const [id, qty] of cart) sub += priceOf(byId.get(id)) * qty;
      totalEl.textContent = money(sub - Number(form.elements.discount.value) + Number(form.elements.transport.value));
    };
    const drawCart = () => {
      lines.replaceChildren(...(cart.size ? [...cart].map(([id, qty]) => {
        const p = byId.get(id);
        const amount = h('span', {}, money(priceOf(p) * qty));
        return h('div', { class: 'cartline' }, h('span', {}, label(p)),
          h('input', { type: 'number', min: 1, max: p.stock, value: qty, 'aria-label': t('qty'), oninput: (e) => {
            cart.set(id, Math.max(0, Math.floor(Number(e.target.value))));
            amount.textContent = money(priceOf(p) * cart.get(id));
            sync();
          } }),
          amount, h('button', { type: 'button', class: 'small danger', 'aria-label': t('remove'), onclick: () => { cart.delete(id); drawCart(); } }, '✕'));
      }) : [h('div', { class: 'empty' }, t('emptyCart'))]));
      sync();
    };
    const search = h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), oninput: () => drawGrid() });
    const drawGrid = () => {
      const q = search.value.toLowerCase();
      grid.replaceChildren(...products.filter((p) => p.active && label(p).toLowerCase().includes(q)).map((p) =>
        h('button', { type: 'button', disabled: p.stock < 1, onclick: () => {
          const add = type() === 'wholesale' && !cart.has(p.id) ? p.wholesaleMin : 1;
          cart.set(p.id, Math.min(p.stock, (cart.get(p.id) || 0) + add));
          drawCart();
        } }, h('strong', {}, label(p)), h('span', {}, money(priceOf(p))), h('span', { class: 'muted' }, `${t('stock')}: ${p.stock}`))));
    };

    const payload = () => ({ ...values(form), items: [...cart].map(([product, qty]) => ({ product, qty })), order: order?.id });
    const paidField = field({ name: 'paid', type: 'number', value: 0 });
    paidField.hidden = true;
    form.append(
      h('h2', {}, t('cart')),
      h('div', { class: 'form' },
        field({ name: 'type', label: 'saleType', value: order?.type || 'retail', options: [['retail', t('retail')], ['wholesale', t('wholesale')]] }),
        field({ name: 'customer', value: order?.customer || '', options: [['', t('walkin')], ...customers.filter((c) => c.active).map((c) => [c.id, c.name])] }),
        field({ name: 'customerName', value: order?.customerName || '' })),
      lines,
      h('div', { class: 'form' },
        field({ name: 'discount', type: 'number', value: order?.discount || 0 }), field({ name: 'transport', type: 'number', value: order?.transport || 0 }),
        field({ name: 'method', value: 'cash', options: ['cash', 'mobile', 'bank', 'credit'].map((m) => [m, t(m)]) }), paidField,
        field({ name: 'delivery', type: 'checkbox' })),
      h('div', { class: 'total' }, h('span', {}, t('total')), totalEl),
      h('div', { class: 'actions' },
        button('saveProforma', async () => {
          const o = await api('orders', payload());
          cart.clear(); drawCart(); showDocument(o, 'proforma');
        }),
        h('button', { class: 'primary' }, t('completeSale'))));
    form.addEventListener('input', (e) => {
      if (e.target.name === 'method') paidField.hidden = e.target.value !== 'credit';
      if (e.target.name === 'type') { drawGrid(); drawCart(); } else sync();
    });
    form.addEventListener('submit', run(async () => {
      const sale = await api('sales', payload());
      await render();
      showDocument(sale, 'receipt');
    }));
    drawGrid();
    drawCart();
    return h('div', { class: 'pos' }, h('section', {}, search, grid), form);
  },

  sales: () => ranged(async (qs, reload) => {
    const rows = await api('sales' + qs);
    return card(null, searchable([
      [t('number'), (s) => s.number], [t('date'), (s) => when(s.at)], [t('customer'), (s) => s.customerName || t('walkin')],
      [t('type'), (s) => t(s.type)], [t('total'), (s) => money(s.total), 'n'], [t('method'), (s) => t(s.method)],
      [t('status'), (s) => [tag(s.status === 'void' ? 'voided' : 'completed', s.status === 'void' ? 'bad' : 'ok'), s.delivery && [' ', tag(s.delivery)]]],
      ['', (s) => h('div', { class: 'actions' },
        button('view', () => showDocument(s, 'receipt'), 'small'),
        s.delivery === 'pending' && s.status !== 'void' && button('markDelivered', async () => { await api(`sales/${s.id}/delivery`, { delivery: 'delivered' }); await reload(); }, 'small'),
        isMgr() && s.status !== 'void' && button('void', () => formModal(`${t('void')} ${s.number}`, [{ name: 'reason', required: true }], (v) => api(`sales/${s.id}/void`, v)), 'small danger'))],
    ], rows, (s) => `${s.number} ${s.customerName} ${s.by}`));
  }),

  async orders() {
    const rows = await api('orders');
    return card(null, searchable([
      [t('number'), (o) => o.number], [t('date'), (o) => when(o.at)], [t('customer'), (o) => o.customerName], [t('total'), (o) => money(o.total), 'n'],
      [t('status'), (o) => tag(o.status)],
      ['', (o) => h('div', { class: 'actions' }, button('view', () => showDocument(o, 'proforma'), 'small'),
        o.status === 'open' && [button('toSale', () => { pendingOrder = o; return go('pos'); }, 'small primary'),
          button('cancel', async () => { if (confirm(t('confirm'))) { await api(`orders/${o.id}/cancel`, {}); await render(); } }, 'small danger')])],
    ], rows, (o) => `${o.number} ${o.customerName}`));
  },

  async products() {
    const rows = await api('products');
    const shape = (p = {}) => [
      { name: 'species', value: p.species, required: true }, { name: 'grade', value: p.grade },
      ...['thickness', 'width', 'length', 'retail', 'wholesale', 'wholesaleMin', 'cost', 'reorder'].map((name) => ({ name, type: 'number', value: p[name] ?? (name === 'wholesaleMin' ? 20 : ''), required: true })),
      { name: 'treated', type: 'checkbox', value: p.treated },
    ];
    return [
      isMgr() && h('p', { class: 'actions' },
        button('adjust', () => formModal(t('adjust'), [
          { name: 'product', options: rows.map((p) => [p.id, label(p)]) }, { name: 'qty', label: 'adjustQty', type: 'number', required: true }, { name: 'note', label: 'reason', required: true },
        ], (v) => api('adjustments', v))),
        button('add', () => formModal(t('products'), [...shape(), { name: 'stock', label: 'openingStock', type: 'number', value: 0 }], (v) => api('products', v)), 'primary')),
      card(null, searchable([
        [t('product'), (p) => [label(p), !p.active && [' ', tag('disabled')]]],
        [t('retail'), (p) => money(p.retail), 'n'], [t('wholesale'), (p) => money(p.wholesale), 'n'],
        ...(isMgr() ? [[t('cost'), (p) => money(p.cost), 'n']] : []),
        [t('stock'), (p) => h('span', { class: p.stock <= p.reorder ? 'tag bad' : '' }, p.stock), 'n'],
        ...(isMgr() ? [['', (p) => h('div', { class: 'actions' },
          button('edit', () => formModal(label(p), shape(p), (v) => api('products/' + p.id, v, 'PUT')), 'small'),
          button(p.active ? 'archive' : 'restore', async () => { await api(`products/${p.id}/active`, { active: !p.active }); await render(); }, 'small'))]] : []),
      ], rows, label)),
    ];
  },

  async purchases() {
    const [products, suppliers] = await Promise.all([api('products'), api('suppliers')]);
    const list = await ranged(async (qs) => card(null, table([
      [t('date'), (p) => when(p.at)], [t('supplier'), (p) => p.supplierName || '-'],
      [t('product'), (p) => p.items.map((i) => h('div', {}, `${i.label} × ${i.qty}`))], [t('permit'), (p) => p.permit],
      [t('total'), (p) => money(p.total), 'n'], [t('paid'), (p) => money(p.paid), 'n'],
    ], await api('purchases' + qs))));
    const receive = () => {
      const lines = h('div');
      const addLine = () => lines.append(h('div', { class: 'form' },
        field({ name: 'product', options: products.filter((p) => p.active).map((p) => [p.id, label(p)]) }),
        field({ name: 'qty', type: 'number', required: true }), field({ name: 'cost', label: 'unitCost', type: 'number', required: true })));
      addLine();
      const d = modal(t('receive'), h('form', { onsubmit: run(async (e) => {
        const head = Object.fromEntries(['supplier', 'permit', 'paid'].map((n) => [n, e.target.elements[n].value]));
        const items = [...lines.children].map((row) => Object.fromEntries([...row.querySelectorAll('input,select')].map((i) => [i.name, i.value])));
        await api('purchases', { ...head, items });
        d.close(); toast(t('saved')); await render();
      }) },
        h('div', { class: 'form' }, field({ name: 'supplier', options: [['', t('none')], ...suppliers.map((s) => [s.id, s.name])] }), field({ name: 'permit' }), field({ name: 'paid', type: 'number', value: 0 })),
        lines, h('p', {}, button('addLine', addLine, 'small')),
        h('p', { class: 'actions' }, button('cancel', () => d.close()), h('button', { class: 'primary' }, t('save')))));
    };
    return [h('p', { class: 'actions' }, button('receive', receive, 'primary')), list];
  },

  movements: () => ranged(async (qs) => card(null, table([
    [t('date'), (m) => when(m.at)], [t('product'), (m) => m.label], [t('type'), (m) => m.type], [t('qty'), (m) => (m.qty > 0 ? '+' : '') + m.qty, 'n'], [t('note'), (m) => m.note], [t('by'), (m) => m.by],
  ], await api('movements' + qs)))),

  customers: () => parties('customers'),
  suppliers: () => parties('suppliers'),

  expenses: () => ranged(async (qs, reload) => {
    const rows = await api('expenses' + qs);
    const cats = ['transport', 'wages', 'rent', 'power', 'sawing', 'treatment', 'fees', 'other'];
    const name = (c) => t(c === 'transport' ? 'transportCat' : c);
    return [
      h('p', { class: 'actions' }, button('add', () => formModal(t('expenses'), [
        { name: 'category', options: cats.map((c) => [c, name(c)]) }, { name: 'amount', type: 'number', required: true }, { name: 'note' },
      ], (v) => api('expenses', v)), 'primary')),
      card(`${t('total')}: ${money(rows.reduce((s, r) => s + r.amount, 0))}`, table([
        [t('date'), (e) => when(e.at)], [t('category'), (e) => name(e.category)], [t('note'), (e) => e.note], [t('by'), (e) => e.by], [t('amount'), (e) => money(e.amount), 'n'],
        ['', (e) => button('remove', async () => { if (confirm(t('confirm'))) { await api(`expenses/${e.id}/delete`, {}); await reload(); } }, 'small danger')],
      ], rows)),
    ];
  }),

  reports: () => ranged(async (qs) => {
    const r = await api('report' + qs);
    const keys = ['count', 'revenue', 'vat', 'cogs', 'gross', 'expenses', 'net'];
    const groups = ['byType', 'byMethod', 'byStaff', 'byProduct', 'byExpense', 'debtors', 'creditors'];
    const naming = { byType: t, byMethod: t, byExpense: (c) => t(c === 'transport' ? 'transportCat' : c) };
    const nameOf = (g, row) => (naming[g] ? naming[g](row.name) : row.name);
    const exportCsv = () => download(`ripoti-${r.from}-${r.to}.csv`, csv([
      [t('reports'), r.from, r.to], ...keys.map((k) => [t(k), r[k]]),
      ...groups.flatMap((g) => [[], [t(g)], ...r[g].map((row) => [nameOf(g, row), row.qty ?? row.phone, row.total])]),
    ]), 'text/csv');
    return [
      h('p', { class: 'actions noprint' }, button('csv', exportCsv), button('print', () => window.print())),
      h('div', { class: 'stats' }, keys.map((k) => stat(k, k === 'count' ? r[k] : money(r[k])))),
      h('div', { class: 'cols' }, groups.map((g) => card(t(g), table([
        [t('name'), (row) => nameOf(g, row)],
        ...(g === 'debtors' || g === 'creditors' ? [[t('phone'), (row) => row.phone]] : [[t('qty'), (row) => row.qty, 'n']]),
        [t('amount'), (row) => money(row.total), 'n'],
      ], r[g])))),
    ];
  }),

  calculator() {
    const out = h('div', { class: 'stats' });
    const form = h('form', { class: 'card form', onsubmit: (e) => e.preventDefault(), oninput: () => {
      const v = Object.fromEntries(Object.entries(values(form)).map(([k, x]) => [k, Number(x)]));
      const bf = (v.thickness * v.width * v.length * v.pieces) / 12;
      out.replaceChildren(stat('boardFeet', bf.toFixed(2)), stat('cubic', (bf * 0.002359737).toFixed(4)),
        stat('estimate', money(v.pricePerFoot * v.length * v.pieces)));
    } }, [['thickness', 2], ['width', 4], ['length', 12], ['pieces', 1], ['pricePerFoot', 0]].map(([name, value]) => field({ name, type: 'number', value })));
    form.dispatchEvent(new Event('input'));
    return [form, out];
  },

  async users() {
    const rows = await api('users');
    const roles = [['staff', t('staff')], ['manager', t('manager')]];
    return [
      h('p', { class: 'actions' }, button('add', () => formModal(t('users'), [
        { name: 'name', required: true }, { name: 'username', required: true }, { name: 'password', type: 'password', required: true }, { name: 'role', options: roles },
      ], (v) => api('users', v)), 'primary')),
      card(null, table([
        [t('name'), (u) => u.name], [t('username'), (u) => u.username], [t('role'), (u) => t(u.role)], [t('status'), (u) => tag(u.active ? 'active' : 'disabled', u.active ? 'ok' : 'bad')],
        ['', (u) => u.role !== 'owner' && h('div', { class: 'actions' },
          button('edit', () => formModal(u.username, [{ name: 'name', value: u.name, required: true }, { name: 'role', value: u.role, options: roles }, { name: 'password', label: 'newPassword', type: 'password' }], (v) => api('users/' + u.id, v, 'PUT')), 'small'),
          button(u.active ? 'disable' : 'enable', async () => { await api('users/' + u.id, { active: !u.active }, 'PUT'); await render(); }, 'small'))],
      ], rows)),
    ];
  },

  audit: () => ranged(async (qs) => card(null, searchable([
    [t('time'), (a) => when(a.at)], [t('by'), (a) => a.by], [t('role'), (a) => t(a.role)], [t('action'), (a) => a.action], [t('note'), (a) => a.detail],
  ], await api('audit' + qs), (a) => `${a.by} ${a.action} ${a.detail}`))),

  settings() {
    return [
      h('form', { class: 'card', onsubmit: run(async (e) => { cfg = await api('settings', values(e.target), 'PUT'); toast(t('saved')); await render(); }) },
        h('div', { class: 'form' }, ['business', 'phone', 'address', 'tin', 'vatRate', 'staffMaxDiscount'].map((name) => field({ name, value: cfg[name], type: /Rate|Discount/.test(name) ? 'number' : 'text' }))),
        h('p', { class: 'actions' }, h('button', { class: 'primary' }, t('save')))),
      card(null, button('backup', async () => download(`backup-${today()}.json`, JSON.stringify(await api('backup'), null, 2), 'application/json'))),
    ];
  },

  account() {
    return h('form', { class: 'card', onsubmit: run(async (e) => { await api('password', values(e.target)); e.target.reset(); toast(t('saved')); }) },
      h('p', {}, `${me.name} · ${me.username} · ${t(me.role)}`),
      h('div', { class: 'form' }, field({ name: 'current', type: 'password', required: true }), field({ name: 'next', type: 'password', required: true }), h('button', { class: 'primary' }, t('save'))));
  },
};

async function parties(kind) {
  const rows = await api(kind);
  const isCust = kind === 'customers';
  const shape = (p = {}) => [
    { name: 'name', value: p.name, required: true }, { name: 'phone', value: p.phone }, { name: 'address', value: p.address },
    ...(isCust ? [{ name: 'type', value: p.type || 'retail', options: [['retail', t('retail')], ['wholesale', t('wholesale')]] },
      ...(isMgr() ? [{ name: 'creditLimit', type: 'number', value: p.creditLimit ?? 0 }] : [])] : []),
  ];
  return [
    h('p', { class: 'actions' }, button('add', () => formModal(t(kind), shape(), (v) => api(kind, v)), 'primary')),
    card(null, searchable([
      [t('name'), (p) => p.name], [t('phone'), (p) => p.phone], [t('address'), (p) => p.address],
      ...(isCust ? [[t('type'), (p) => t(p.type)], [t('creditLimit'), (p) => money(p.creditLimit), 'n']] : []),
      [t('balance'), (p) => money(p.balance), 'n'],
      ['', (p) => h('div', { class: 'actions' },
        p.balance > 0 && button('pay', () => formModal(`${p.name} — ${money(p.balance)}`, [
          { name: 'amount', type: 'number', required: true }, { name: 'method', options: ['cash', 'mobile', 'bank'].map((m) => [m, t(m)]) },
        ], (v) => api('payments', { ...v, party: kind, id: p.id })), 'small primary'),
        isMgr() && button('edit', () => formModal(p.name, shape(p), (v) => api(`${kind}/${p.id}`, v, 'PUT')), 'small'))],
    ], rows, (p) => `${p.name} ${p.phone}`)),
  ];
}

// ---------- Fremu ya app ----------
const MENU = {
  staff: ['dashboard', 'pos', 'sales', 'orders', 'products', 'customers', 'calculator', 'account'],
  manager: ['dashboard', 'pos', 'sales', 'orders', 'products', 'purchases', 'movements', 'customers', 'suppliers', 'expenses', 'reports', 'calculator', 'account'],
  owner: ['dashboard', 'pos', 'sales', 'orders', 'products', 'purchases', 'movements', 'customers', 'suppliers', 'expenses', 'reports', 'calculator', 'users', 'audit', 'settings', 'account'],
};
const toggles = (redraw) => [
  h('button', { type: 'button', 'aria-label': 'Language', onclick: () => { toggleLang(); redraw(); } }, lang === 'sw' ? 'EN' : 'SW'),
  h('button', { type: 'button', 'aria-label': 'Theme', onclick: () => { toggleTheme(); redraw(); } }, theme === 'dark' ? '☀️' : '🌙'),
];
const applyPrefs = () => { document.documentElement.dataset.theme = theme; document.documentElement.lang = lang; };
const go = (name) => { page = name; return render(); };

let renderId = 0;
async function render() {
  const id = ++renderId;
  applyPrefs();
  if (!MENU[me.role].includes(page)) page = 'dashboard';
  let content;
  try { content = await PAGES[page](); } catch (e) { content = card(null, e.message); }
  if (id !== renderId || !me) return;
  const side = h('aside', {},
    h('div', { class: 'brand' }, h('img', { src: '/icon.svg', alt: '' }), cfg.business),
    h('nav', {}, MENU[me.role].map((name) => h('button', { type: 'button', 'aria-current': name === page ? 'page' : null, onclick: () => go(name) }, t(name))),
      h('button', { type: 'button', onclick: run(async () => { await api('logout', {}); page = 'dashboard'; await start(); }) }, t('logout'))));
  $root.replaceChildren(h('div', { class: 'layout' }, side, h('main', {},
    h('div', { class: 'top' }, h('button', { type: 'button', class: 'menu', 'aria-label': 'Menu', onclick: () => side.classList.toggle('open') }, '☰'),
      h('h1', {}, t(page)), h('span', { class: 'tag' }, `${me.name} · ${t(me.role)}`), toggles(render)),
    content)));
}

function authScreen(info) {
  applyPrefs();
  const first = info.needsSetup;
  const fields = first
    ? [{ name: 'business', required: true }, { name: 'name', required: true }, { name: 'username', required: true }, { name: 'password', type: 'password', required: true },
      ...(info.needsKey ? [{ name: 'setupKey', type: 'password', required: true }] : [])]
    : [{ name: 'username', required: true }, { name: 'password', type: 'password', required: true }];
  $root.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card' },
    h('div', { class: 'top' }, h('h1', {}, 'Mbao Manager'), toggles(() => authScreen(info))),
    h('form', { onsubmit: run(async (e) => { await api(first ? 'setup' : 'login', values(e.target)); await start(); }) },
      fields.map(field), h('button', { class: 'primary' }, t(first ? 'setup' : 'login'))))));
}

async function start() {
  try {
    const info = await api('status');
    me = info.user;
    cfg = info.settings;
    document.querySelectorAll('dialog').forEach((d) => d.close());
    if (me) await render(); else authScreen(info);
  } catch (e) { toast(e.message); }
}
start();
