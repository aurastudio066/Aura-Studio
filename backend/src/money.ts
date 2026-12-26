/* Aura Income: bills, payments, expenses. Only a signed-in administrator can call these. Amounts are whole rupees. */
import { phone, type Admin } from './admin.ts';
import { HttpError, bad, id, int, logStmt, pick, str, type Call } from './core.ts';

const DAY = 864e5, MAX = 1e8;
export const KINDS = ['tutes', 'design', 'typing', 'social', 'other'] as const;
type Op = (c: Call, a: Admin) => Promise<unknown>;
const log = (c: Call, a: Admin, type: string, detail: string) => logStmt(c.env, c.now, { type, actor: a.name, detail });
const PAID = '(SELECT COALESCE(SUM(p.amount),0) FROM bill_payments p WHERE p.bill_id=b.id)';
const when = (v: unknown, c: Call, name: string) => int(v ?? c.now, 0, c.now + 5 * 366 * DAY, name);
const past = (v: unknown, c: Call, name: string) => int(v ?? c.now, 0, c.now + DAY, name);

export const SETUP = { name: 'Aura Studio', line: '', phone: '074 367 9781', email: '', bank: '', footer: 'Thank you for choosing Aura Studio.' };
async function setup(c: Call) { const r = (await c.env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('bill','typing')").all<{ key: string; value: string }>()).results, get = (k: string) => { const x = r.find(v => v.key === k); return x ? JSON.parse(x.value) : {}; }; return { ...SETUP, ...get('bill'), rates: get('typing') }; }

async function oneBill(c: Call, x: string) {
  const [b, p] = await c.env.DB.batch([c.env.DB.prepare(`SELECT b.*,${PAID} paid FROM bills b WHERE b.id=?`).bind(x), c.env.DB.prepare('SELECT * FROM bill_payments WHERE bill_id=? ORDER BY paid_at,rowid').bind(x)]);
  if (!b.results.length) throw new HttpError(404, 'not_found', 'This bill was not found.');
  return { bill: b.results[0] as any, payments: p.results };
}
function lines(v: unknown): { list: { d: string; q: number; p: number }[]; sum: number } {
  if (!Array.isArray(v) || !v.length || v.length > 40) throw bad('Add at least one line, and not more than 40.');
  const list = v.map(x => ({ d: str(x?.d, 200, 'Description', 1), q: int(x?.q, 1, 1e5, 'Quantity'), p: int(x?.p, 0, MAX, 'Price') })), sum = list.reduce((s, x) => s + x.q * x.p, 0);
  if (sum > MAX) throw bad('The total is too large.'); return { list, sum };
}

/* The part that bills, quotations and monthly bills have in common */
function work(c: Call) {
  const d = c.data, { list, sum } = lines(d.items), discount = int(d.discount ?? 0, 0, MAX, 'Discount'), total = sum - discount; if (total < 0) throw bad('The discount is larger than the total.');
  return { name: str(d.name, 120, 'Customer name', 1), wa: phone(d.whatsapp), kind: pick(d.kind, KINDS, 'Kind of work'), items: JSON.stringify(list), discount, total, note: str(d.note, 500, 'Note') };
}
const nextNo = async (c: Call, key: string, head: string) => head + String((await c.env.DB.prepare('INSERT INTO counters VALUES(?,1) ON CONFLICT(name) DO UPDATE SET value=value+1 RETURNING value').bind(key).first<{ value: number }>())!.value).padStart(4, '0');
/* A bill made from a quotation or a monthly bill. Its id is fixed, so pressing twice, or on two devices, gives one bill. "also" runs in the same step. */
async function billFrom(c: Call, a: Admin, x: string, s: any, items: string, issued: number, due: number | null, also: any[]) {
  const db = c.env.DB, there = () => db.prepare('SELECT 1 x FROM bills WHERE id=?').bind(x).first();
  if (await there()) { await db.batch(also); return oneBill(c, x); }
  const number = await nextNo(c, 'bill', 'INV-');
  try { await db.batch([db.prepare('INSERT INTO bills(id,number,name,whatsapp,kind,items,discount,total,issued_at,due_at,note,void,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?)').bind(x, number, s.name, s.whatsapp, s.kind, items, s.discount, s.total, issued, due, s.note, c.now), ...also, log(c, a, 'bill_added', `${number}, ${s.name}, Rs. ${s.total}`)]); } catch (e) { if (!await there()) throw e; }
  return oneBill(c, x);
}
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ym = (v: unknown) => { const s = str(v, 7, 'Month', 7); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(s)) throw bad('Month is not valid.'); return s; };
const after = (m: string) => { const y = +m.slice(0, 4), n = +m.slice(5); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`; };
async function one(c: Call, table: 'quotes' | 'monthly') { const r = await c.env.DB.prepare(`SELECT * FROM ${table} WHERE id=?`).bind(id(c.data.id)).first<any>(); if (!r) throw new HttpError(404, 'not_found', table === 'quotes' ? 'This quotation was not found.' : 'This monthly bill was not found.'); return r; }

export const money: Record<string, Op> = {
  /* Everything for one period, together with every bill that is not fully paid yet. */
  async 'money.list'(c) {
    const f = int(c.data.from, 0, 1e14, 'Date'), t = int(c.data.to, 0, 1e14, 'Date'), db = c.env.DB;
    const some = `SELECT b.id FROM bills b WHERE (b.issued_at>=?1 AND b.issued_at<?2) OR (b.void=0 AND b.total>${PAID}) UNION SELECT q.bill_id FROM bill_payments q WHERE q.paid_at>=?1 AND q.paid_at<?2`;
    const r = await db.batch([db.prepare(`SELECT b.*,${PAID} paid FROM bills b WHERE b.id IN (${some}) ORDER BY b.issued_at DESC,b.number DESC`).bind(f, t), db.prepare(`SELECT * FROM bill_payments WHERE bill_id IN (${some}) ORDER BY paid_at,rowid`).bind(f, t),
      db.prepare('SELECT * FROM expenses WHERE spent_at>=? AND spent_at<? ORDER BY spent_at DESC,id').bind(f, t), db.prepare('SELECT p.id,p.amount,p.method,p.note,p.paid_at,c.name FROM payments p JOIN customers c ON c.id=p.customer_id WHERE p.paid_at>=? AND p.paid_at<? ORDER BY p.paid_at').bind(f, t),
      db.prepare('SELECT MIN(t) t FROM (SELECT MIN(issued_at) t FROM bills UNION ALL SELECT MIN(paid_at) FROM bill_payments UNION ALL SELECT MIN(spent_at) FROM expenses UNION ALL SELECT MIN(paid_at) FROM payments UNION ALL SELECT MIN(received_at) FROM other_income)'),
      db.prepare('SELECT * FROM other_income WHERE received_at>=? AND received_at<? ORDER BY received_at DESC,id').bind(f, t),
      db.prepare("SELECT * FROM quotes ORDER BY status='open' DESC,issued_at DESC,number DESC LIMIT 500"), db.prepare('SELECT * FROM monthly ORDER BY active DESC,next_month,day,name')]);
    return { bills: r[0].results, payments: r[1].results, expenses: r[2].results, hub: r[3].results, first: (r[4].results[0] as any).t, other: r[5].results, quotes: r[6].results, monthly: r[7].results, setup: await setup(c) };
  },
  async 'money.bill'(c) { return oneBill(c, id(c.data.id)); },
  async 'money.people'(c) { return { people: (await c.env.DB.prepare("SELECT name,MAX(whatsapp) whatsapp FROM (SELECT name,whatsapp FROM customers UNION ALL SELECT name,whatsapp FROM bills UNION ALL SELECT name,whatsapp FROM quotes UNION ALL SELECT name,whatsapp FROM monthly) GROUP BY name ORDER BY name LIMIT 2000").all()).results }; },

  /* The browser chooses the number "key" for a new bill. If the answer got lost and it asks again, no second bill is made. */
  async 'money.bill.save'(c, a) {
    const d = c.data, db = c.env.DB, x = id(d.id ?? d.key), { list, sum } = lines(d.items), discount = int(d.discount ?? 0, 0, MAX, 'Discount'), total = sum - discount;
    if (total < 0) throw bad('The discount is larger than the total.');
    const name = str(d.name, 120, 'Customer name', 1), wa = phone(d.whatsapp), kind = pick(d.kind, KINDS, 'Kind of work'), issued = when(d.issuedAt, c, 'Date'), due = d.dueAt == null ? null : when(d.dueAt, c, 'Due date'), note = str(d.note, 500, 'Note');
    if (d.id) {
      const r = await db.prepare(`UPDATE bills AS b SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,issued_at=?8,due_at=?9,note=?10 WHERE id=?1 AND void=0 AND ${PAID}<=?7 RETURNING number`).bind(x, name, wa, kind, JSON.stringify(list), discount, total, issued, due, note).first<{ number: string }>();
      if (!r) { const o = await oneBill(c, x); throw bad(o.bill.void ? 'This bill is cancelled. Bring it back first.' : `The customer has already paid Rs. ${o.bill.paid.toLocaleString('en')}. The total cannot be less than that.`); }
      await log(c, a, 'bill_edited', `${r.number}, ${name}, Rs. ${total}`).run(); return oneBill(c, x);
    }
    const paid = int(d.paid ?? 0, 0, MAX, 'Paid amount'), method = str(d.method, 60, 'Method'); if (paid > total) throw bad('The paid amount is more than the total.');
    if (await db.prepare('SELECT 1 x FROM bills WHERE id=?').bind(x).first()) return oneBill(c, x);
    const n = (await db.prepare("INSERT INTO counters VALUES('bill',1) ON CONFLICT(name) DO UPDATE SET value=value+1 RETURNING value").first<{ value: number }>())!.value, number = 'INV-' + String(n).padStart(4, '0');
    await db.batch([db.prepare('INSERT INTO bills(id,number,name,whatsapp,kind,items,discount,total,issued_at,due_at,note,void,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?)').bind(x, number, name, wa, kind, JSON.stringify(list), discount, total, issued, due, note, c.now),
      ...(paid ? [db.prepare('INSERT INTO bill_payments VALUES(?,?,?,?,?)').bind(x + '-1', x, paid, method, Math.min(issued, c.now))] : []), log(c, a, 'bill_added', `${number}, ${name}, Rs. ${total}`)]);
    return oneBill(c, x);
  },
  /* Quotations. They are never counted as income. */
  async 'money.quote.save'(c, a) {
    const d = c.data, db = c.env.DB, x = id(d.id ?? d.key), w = work(c), issued = when(d.issuedAt, c, 'Date'), valid = d.validUntil == null ? null : when(d.validUntil, c, 'Last day of the price'), get = () => db.prepare('SELECT * FROM quotes WHERE id=?').bind(x).first<any>();
    if (d.id) {
      const r = await db.prepare("UPDATE quotes SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,issued_at=?8,valid_until=?9,note=?10 WHERE id=?1 AND status<>'accepted' RETURNING *").bind(x, w.name, w.wa, w.kind, w.items, w.discount, w.total, issued, valid, w.note).first<any>();
      if (!r) throw bad('This quotation has a bill already. Change the bill.'); await log(c, a, 'quote_edited', `${r.number}, ${w.name}, Rs. ${w.total}`).run(); return { quote: r };
    }
    const old = await get(); if (old) return { quote: old }; const number = await nextNo(c, 'quote', 'QUO-');
    await db.batch([db.prepare("INSERT INTO quotes VALUES(?,?,?,?,?,?,?,?,?,?,?,'open',NULL,?)").bind(x, number, w.name, w.wa, w.kind, w.items, w.discount, w.total, issued, valid, w.note, c.now), log(c, a, 'quote_added', `${number}, ${w.name}, Rs. ${w.total}`)]); return { quote: await get() };
  },
  async 'money.quote.status'(c, a) {
    const s = pick(c.data.status, ['open', 'declined'] as const, 'Status'), q = await one(c, 'quotes'), r = await c.env.DB.prepare("UPDATE quotes SET status=? WHERE id=? AND status<>'accepted' RETURNING *").bind(s, q.id).first<any>(); if (!r) throw bad('This quotation has a bill already.');
    await log(c, a, s === 'open' ? 'quote_reopened' : 'quote_declined', q.number).run(); return { quote: r };
  },
  async 'money.quote.bill'(c, a) {
    const q = await one(c, 'quotes'), x = 'quo-' + q.id;
    return billFrom(c, a, x, q, q.items, c.now, null, [c.env.DB.prepare("UPDATE quotes SET status='accepted',bill_id=? WHERE id=?").bind(x, q.id)]);
  },
  async 'money.quote.delete'(c, a) { const q = await one(c, 'quotes'); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM quotes WHERE id=?').bind(q.id), log(c, a, 'quote_deleted', `${q.number}, ${q.name}`)]); return {}; },

  /* Bills that come again every month. Nothing is made or sent by itself: the owner presses the button. */
  async 'money.monthly.save'(c, a) {
    const d = c.data, w = work(c), dd = int(d.day, 1, 31, 'Day of the month'), days = int(d.dueDays ?? 0, 0, 60, 'Days to pay'), next = ym(d.next), on = d.active === false ? 0 : 1;
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO monthly VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13) ON CONFLICT(id) DO UPDATE SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,day=?8,due_days=?9,note=?10,active=?11,next_month=?12').bind(id(d.id), w.name, w.wa, w.kind, w.items, w.discount, w.total, dd, days, w.note, on, next, c.now), log(c, a, 'monthly_saved', `${w.name}, Rs. ${w.total}`)]); return {};
  },
  async 'money.monthly.bill'(c, a) {
    const m = await one(c, 'monthly'), month = ym(c.data.month), x = `mon-${month}-${m.id}`, y = +month.slice(0, 4), n = +month.slice(5), db = c.env.DB;
    if (m.next_month !== month) { if (await db.prepare('SELECT 1 x FROM bills WHERE id=?').bind(x).first()) return oneBill(c, x); throw bad('This list has changed. Open the page again.'); }
    const planned = Date.UTC(y, n - 1, Math.min(m.day, new Date(Date.UTC(y, n, 0)).getUTCDate()), 6, 30), items = JSON.stringify(JSON.parse(m.items).map((i: any) => ({ ...i, d: `${i.d.slice(0, 180)}, ${NAMES[n - 1]} ${y}` })));   // 6:30 UTC is noon in Sri Lanka
    return billFrom(c, a, x, m, items, Math.min(planned, c.now), m.due_days ? c.now + m.due_days * DAY : null, [db.prepare('UPDATE monthly SET next_month=? WHERE id=? AND next_month=?').bind(after(month), m.id, month)]);
  },
  async 'money.monthly.skip'(c, a) {
    const m = await one(c, 'monthly'), month = ym(c.data.month), r = await c.env.DB.prepare('UPDATE monthly SET next_month=? WHERE id=? AND next_month=?').bind(after(month), m.id, month).run(); if (r.meta.changes) await log(c, a, 'monthly_skipped', `${m.name}, ${month}`).run(); return {};
  },
  async 'money.monthly.delete'(c, a) { const m = await one(c, 'monthly'); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM monthly WHERE id=?').bind(m.id), log(c, a, 'monthly_deleted', m.name)]); return {}; },
  async 'money.bill.void'(c, a) {
    const v = c.data.void === true ? 1 : 0, r = await c.env.DB.prepare('UPDATE bills SET void=? WHERE id=? RETURNING number').bind(v, id(c.data.id)).first<{ number: string }>(); if (!r) throw new HttpError(404, 'not_found', 'This bill was not found.');
    await log(c, a, v ? 'bill_cancelled' : 'bill_restored', r.number).run(); return oneBill(c, c.data.id);
  },
  async 'money.pay'(c, a) {
    const d = c.data, k = id(d.key), x = id(d.bill), amount = int(d.amount, 1, MAX, 'Amount'), db = c.env.DB;
    const r = await db.prepare(`INSERT INTO bill_payments SELECT ?1,b.id,?3,?4,?5 FROM bills b WHERE b.id=?2 AND b.void=0 AND b.total-${PAID}>=?3 AND NOT EXISTS(SELECT 1 FROM bill_payments z WHERE z.id=?1)`).bind(k, x, amount, str(d.method, 60, 'Method'), past(d.at, c, 'Date')).run();
    const o = await oneBill(c, x);
    if (r.meta.changes !== 1 && !o.payments.some((p: any) => p.id === k)) throw bad(o.bill.void ? 'This bill is cancelled.' : `Only Rs. ${(o.bill.total - o.bill.paid).toLocaleString('en')} is left to pay on this bill.`);
    if (r.meta.changes === 1) await log(c, a, 'bill_payment', `${o.bill.number}, ${o.bill.name}, Rs. ${amount}`).run(); return o;
  },
  async 'money.pay.delete'(c, a) {
    const r = await c.env.DB.prepare('DELETE FROM bill_payments WHERE id=? RETURNING bill_id,amount').bind(id(c.data.id)).first<{ bill_id: string; amount: number }>(); if (!r) throw new HttpError(404, 'not_found', 'This payment was not found.');
    const o = await oneBill(c, r.bill_id); await log(c, a, 'bill_payment_deleted', `${o.bill.number}, Rs. ${r.amount}`).run(); return o;
  },
  async 'money.expense.save'(c, a) {
    const d = c.data, amount = int(d.amount, 1, MAX, 'Amount'), cat = str(d.category, 60, 'Category', 1);
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO expenses VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET amount=?2,category=?3,note=?4,spent_at=?5').bind(id(d.id), amount, cat, str(d.note, 300, 'Note'), past(d.at, c, 'Date')), log(c, a, 'expense_saved', `${cat}, Rs. ${amount}`)]); return {};
  },
  async 'money.expense.delete'(c, a) { const r = await c.env.DB.prepare('DELETE FROM expenses WHERE id=? RETURNING amount,category').bind(id(c.data.id)).first(); if (r) await log(c, a, 'expense_deleted', `${r.category}, Rs. ${r.amount}`).run(); return {}; },
  async 'money.other.save'(c, a) {
    const d = c.data, amount = int(d.amount, 1, MAX, 'Amount'), kind = pick(d.kind, [...KINDS, 'earlier'] as const, 'Kind of work');
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO other_income VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET amount=?2,kind=?3,note=?4,received_at=?5').bind(id(d.id), amount, kind, str(d.note, 300, 'Note'), past(d.at, c, 'Date')), log(c, a, 'income_saved', `Rs. ${amount}`)]); return {};
  },
  async 'money.other.delete'(c, a) { const r = await c.env.DB.prepare('DELETE FROM other_income WHERE id=? RETURNING amount').bind(id(c.data.id)).first(); if (r) await log(c, a, 'income_deleted', 'Rs. ' + r.amount).run(); return {}; },
  /* Many amounts at once, from a pasted list. Each line has a fixed id, so the same list can be sent again without counting twice. */
  async 'money.other.import'(c, a) {
    const read = (v: unknown, cat: boolean) => { if (!Array.isArray(v) || v.length > 200) throw bad('Add up to 200 lines at a time.'); return JSON.stringify(v.map(x => ({ i: id(x?.id), m: int(x?.amount, 1, MAX, 'Amount'), k: cat ? str(x?.category, 60, 'Category', 1) : pick(x?.kind, [...KINDS, 'earlier'] as const, 'Kind of work'), n: str(x?.note, 300, 'Note'), t: past(x?.at, c, 'Date') }))); };
    const inn = read(c.data.income, false), out = read(c.data.spent, true), db = c.env.DB, get = "json_extract(value,'$.i'),json_extract(value,'$.m'),json_extract(value,'$.k'),json_extract(value,'$.n'),json_extract(value,'$.t') FROM json_each(?) WHERE 1";
    const r = await db.batch([db.prepare(`INSERT INTO other_income SELECT ${get} ON CONFLICT(id) DO NOTHING`).bind(inn), db.prepare(`INSERT INTO expenses SELECT ${get} ON CONFLICT(id) DO NOTHING`).bind(out)]), n = r[0].meta.changes + r[1].meta.changes;
    if (n) await log(c, a, 'income_list_added', n + ' line(s)').run(); return { added: n };
  },
  /* The usual price of one typed page in each language */
  async 'money.rates'(c, a) {
    const d = c.data, v = Object.fromEntries(['sinhala', 'english', 'tamil'].map(k => [k, int(d[k] ?? 0, 0, 1e6, 'Price for a page')]));
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO settings VALUES('typing',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(JSON.stringify(v)), log(c, a, 'settings_changed', 'typing prices')]); return { rates: v };
  },
  async 'money.setup'(c, a) {
    const d = c.data, v = { name: str(d.name, 60, 'Name', 1), line: str(d.line, 120, 'Address'), phone: str(d.phone, 40, 'Phone'), email: str(d.email, 100, 'Email'), bank: str(d.bank, 400, 'Bank details'), footer: str(d.footer, 200, 'Last line') };
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO settings VALUES('bill',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(JSON.stringify(v)), log(c, a, 'settings_changed', 'bill')]); return { setup: v };
  },
};
