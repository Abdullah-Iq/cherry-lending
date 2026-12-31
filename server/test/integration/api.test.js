// Runs against the Firebase emulators: see "npm test" in ../firebase.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createHmac, randomBytes } from 'node:crypto';
import { app } from '../../src/app.js';
import { auth, db } from '../../src/config/firebase.js';
import { usePaddle } from '../../src/services/paddle.js';
import { paymentLines } from '../../src/services/payments.js';
import { startSearchIndex } from '../../src/services/search.js';
import { seed } from '../../src/services/seed.js';

const password = randomBytes(12).toString('hex');
const tokens = {};
let users, server, base;
let paddleDown = false;
const refunds = [];
const sessions = new Map();

async function call(who, method, path, body) {
  const res = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) }, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}
async function signIn(email) {
  const res = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  return (await res.json()).idToken;
}
const bookId = async (title) => (await db.collection('books').where('title', '==', title).get()).docs[0].id;
const get = async (path) => (await db.doc(path).get()).data();
const notes = async (key) => (await db.collection('notifications').where('userId', '==', users[key].uid).get()).docs.map((d) => d.data().title);

before(async () => {
  usePaddle(async (method, path, body) => {
    if (method === 'POST' && path === '/transactions') {
      const id = `txn_${sessions.size + 1}`;
      const total = String(body.items.reduce((sum, i) => sum + Number(i.price.unit_price.amount), 0));
      assert.deepEqual(body.items.map((i) => i.price.quantity), [{ minimum: 1, maximum: 1 }]); // the payer cannot change the order
      const s = { id, status: 'ready', details: { totals: { total, currency_code: 'USD' }, line_items: body.items.map((_, i) => ({ id: `txnitm_${id}_${i}` })) } };
      sessions.set(id, s); return s;
    }
    if (path.startsWith('/transactions/')) return sessions.get(path.split('/')[2]);
    if (method === 'GET') return refunds.filter((r) => path.includes(`=${r.transaction_id}&`));
    if (paddleDown) throw new Error('Paddle is down');
    refunds.push({ ...body, status: 'pending_approval' });
  });
  users = await seed(password);
  await startSearchIndex();
  for (const key of Object.keys(users)) tokens[key] = await signIn(`${key}@cherry.test`);
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.close(); setTimeout(() => process.exit(), 200); });

test('authentication and roles', async () => {
  assert.equal((await call(null, 'GET', '/search')).status, 401);
  tokens.fake = 'abc';
  assert.equal((await call('fake', 'GET', '/search')).status, 401);
  assert.equal((await call('ali', 'GET', '/admin/stats')).status, 403);
  assert.equal((await call('librarian', 'GET', '/admin/stats')).status, 200);
  assert.equal((await call('librarian', 'PATCH', `/admin/users/${users.ali.uid}`, { role: 'admin' })).status, 403);
  assert.equal((await call('admin', 'PATCH', `/admin/users/${users.admin.uid}`, { role: 'member' })).status, 400);
});

test('an unverified email cannot list books', async () => {
  const u = await auth.createUser({ email: 'new@cherry.test', password });
  await db.doc(`users/${u.uid}`).set({ displayName: 'New', role: 'member', status: 'active' });
  tokens.fresh = await signIn('new@cherry.test');
  assert.equal((await call('fresh', 'POST', '/books', {})).status, 403);
});

const titles = (r) => r.data.results.map((x) => x.book.title);
const search = (q, mode, extra = '') => call('ali', 'GET', `/search?q=${encodeURIComponent(q)}&mode=${mode}${extra}`);

test('search: keyword, fuzzy and semantic each do something the others cannot', async (t) => {
  const show = async (q) => { for (const m of ['keyword', 'fuzzy', 'semantic', 'hybrid']) t.diagnostic(`${q} | ${m}: ${titles(await search(q, m)).slice(0, 4).join(' ; ')}`); };
  for (const q of ['hobbit', 'algoritms cormn', 'staying focused while studying', 'space and astronomy', 'detective solving a crime', 'zxqv blorp']) await show(q);
  assert.equal(titles(await search('hobbit', 'keyword'))[0], 'The Hobbit');
  assert.deepEqual(titles(await search('algoritms cormn', 'keyword')), []);
  assert.equal(titles(await search('algoritms cormn', 'fuzzy'))[0], 'Introduction to Algorithms');
  assert.ok(titles(await search('staying focused while studying', 'semantic')).slice(0, 2).includes('Deep Work'));
  assert.ok(!titles(await search('space and astronomy', 'keyword')).includes('Cosmos'));
  assert.equal(titles(await search('space and astronomy', 'semantic'))[0], 'Cosmos');
  const hybrid = await search('hobbit', 'hybrid');
  assert.equal(titles(hybrid)[0], 'The Hobbit');
  assert.ok(Object.keys(hybrid.data.results[0].matches).length >= 2);
  assert.deepEqual(titles(await search('zxqv blorp', 'hybrid')), []);
});

test('search: filters, sorting, pages and bad input', async () => {
  const r = await call('ali', 'GET', '/search?minDeposit=1000&maxDeposit=1500&sort=deposit_asc&categories=fantasy,science');
  const deposits = r.data.results.map((x) => x.book.deposit);
  assert.ok(deposits.length >= 3 && deposits.every((d) => d >= 1000 && d <= 1500));
  assert.deepEqual(deposits, [...deposits].sort((a, b) => a - b));
  const p2 = await call('ali', 'GET', '/search?page=2&pageSize=10');
  assert.equal(p2.data.total, 18); assert.equal(p2.data.results.length, 8);
  assert.equal((await call('ali', 'GET', '/search?minDeposit=abc')).status, 400);
});

test('books: create, sanitise, update, owner only, delete', async () => {
  const input = { title: 'Test Driven Development', author: 'Kent Beck', categoryId: 'computer-science', condition: 'good', deposit: 0, feePerWeek: 0, maxDays: 14, city: 'Lahore',
    descriptionHtml: '<p onclick="x()">Write tests first</p><p>Then code</p><script>alert(1)</script><a href="javascript:alert(1)">x</a>' };
  assert.equal((await call('ali', 'POST', '/books', { ...input, title: '' })).status, 400);
  assert.equal((await call('ali', 'POST', '/books', { ...input, coverUrl: 'https://evil.example/x.jpg' })).status, 400);
  const made = await call('ali', 'POST', '/books', input);
  assert.equal(made.status, 201);
  const book = await get(`books/${made.data.id}`);
  assert.ok(!/script|onclick|javascript/.test(book.descriptionHtml), book.descriptionHtml);
  assert.equal(book.descriptionText, 'Write tests first Then code x');
  assert.equal((await call('sara', 'PATCH', `/books/${made.data.id}`, { title: 'Mine' })).status, 403);
  assert.equal((await call('ali', 'PATCH', `/books/${made.data.id}`, { deposit: 50 })).status, 200);
  assert.equal((await call('sara', 'DELETE', `/books/${made.data.id}`)).status, 403);
  assert.equal((await call('ali', 'DELETE', `/books/${made.data.id}`)).status, 204);
  assert.equal(await get(`bookVectors/${made.data.id}`), undefined);
});

test('complete loan: request, approve, pay, meet, hand over, return, refund, review', async () => {
  const id = await bookId('The Hobbit');
  assert.equal((await call('sara', 'POST', '/loans', { bookId: id, days: 7 })).status, 400); // own book
  assert.equal((await call('ali', 'POST', '/loans', { bookId: id, days: 60 })).status, 400); // too long
  const loan = (await call('ali', 'POST', '/loans', { bookId: id, days: 10 })).data.id;
  assert.equal((await call('ali', 'POST', '/loans', { bookId: id, days: 10 })).status, 409);
  const rival = (await call('bilal', 'POST', '/loans', { bookId: id, days: 7 })).data.id;
  assert.equal((await call('ali', 'POST', `/loans/${loan}/approve`)).status, 403);
  assert.equal((await call('sara', 'POST', `/loans/${loan}/approve`)).status, 200);
  assert.equal((await get(`loans/${rival}`)).status, 'declined');
  assert.equal((await get(`books/${id}`)).status, 'reserved');
  assert.equal((await call('sara', 'POST', `/loans/${loan}/handover`)).status, 409); // not paid

  assert.equal((await call('bilal', 'POST', `/loans/${loan}/checkout`)).status, 403);
  assert.equal((await call('ali', 'POST', `/loans/${loan}/checkout`)).status, 200);
  const session = [...sessions.values()].at(-1);
  assert.equal(session.details.totals.total, String(Math.round(100000 / 280) + Math.round(10000 / 280)));
  assert.equal((await call('ali', 'POST', `/loans/${loan}/checkout`)).status, 200);
  assert.equal([...sessions.values()].at(-1), session); // pressing Pay again opens the same payment
  const page = await fetch(`${base.replace('/api', '')}/pay?_ptxn=${session.id}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Rs 1,100/);
  assert.equal((await fetch(`${base.replace('/api', '')}/pay?_ptxn=txn_none`)).status, 404);
  assert.equal((await call('ali', 'POST', `/loans/${loan}/verify-payment`)).data.paid, false);
  assert.equal((await get(`loans/${loan}`)).paymentStatus, 'unpaid');
  session.status = 'completed';
  const realTotal = session.details.totals.total;
  session.details.totals.total = '1';
  assert.equal((await call('ali', 'POST', `/loans/${loan}/verify-payment`)).status, 409); // wrong amount
  assert.equal((await get(`loans/${loan}`)).paymentStatus, 'unpaid');
  session.details.totals.total = realTotal;
  await Promise.all([1, 2].map(() => call('ali', 'POST', `/loans/${loan}/verify-payment`)));
  assert.equal((await get(`loans/${loan}`)).paymentStatus, 'paid');
  assert.equal((await notes('sara')).filter((t) => t === 'Payment received').length, 1);

  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  assert.equal((await call('bilal', 'GET', `/meetups/slots?loanId=${loan}&date=${date}`)).status, 403);
  const { slots } = (await call('ali', 'GET', `/meetups/slots?loanId=${loan}&date=${date}`)).data;
  assert.equal(slots.length, 14);
  const meet = { loanId: loan, purpose: 'pickup', startsAt: slots[0], place: { name: 'University Library' } };
  assert.equal((await call('ali', 'POST', '/meetups', { ...meet, startsAt: new Date(Date.parse(slots[0]) - 7200000).toISOString() })).status, 400);
  assert.equal((await call('ali', 'POST', '/meetups', meet)).status, 201);

  // Two borrowers race for one free slot with the same owner: exactly one wins.
  const other = await bookId('Pride and Prejudice');
  const third = await bookId('The Alchemist');
  const l2 = (await call('bilal', 'POST', '/loans', { bookId: other, days: 7 })).data.id;
  const l3 = (await call('ali', 'POST', '/loans', { bookId: third, days: 7 })).data.id;
  await call('sara', 'POST', `/loans/${l2}/approve`); await call('sara', 'POST', `/loans/${l3}/approve`);
  assert.equal((await call('bilal', 'POST', '/meetups', { ...meet, loanId: l2 })).status, 409);
  const race = await Promise.all([call('bilal', 'POST', '/meetups', { ...meet, loanId: l2, startsAt: slots[3] }), call('ali', 'POST', '/meetups', { ...meet, loanId: l3, startsAt: slots[3] })]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  await call('bilal', 'POST', `/loans/${l2}/cancel`); await call('ali', 'POST', `/loans/${l3}/cancel`);
  assert.ok((await call('ali', 'GET', `/meetups/slots?loanId=${loan}&date=${date}`)).data.slots.includes(slots[3])); // freed again

  assert.equal((await call('ali', 'POST', `/loans/${loan}/review`, { rating: 5 })).status, 409);
  assert.equal((await call('sara', 'POST', `/loans/${loan}/handover`)).status, 200);
  assert.equal((await call('sara', 'DELETE', `/books/${id}`)).status, 409);
  assert.equal((await call('sara', 'POST', `/loans/${loan}/return`)).status, 200);
  assert.deepEqual(refunds.at(-1).items, [{ item_id: session.details.line_items[0].id, type: 'partial', amount: '357' }]); // deposit only
  assert.equal((await get(`books/${id}`)).status, 'available');
  assert.equal((await call('ali', 'POST', `/loans/${loan}/review`, { rating: 4 })).status, 201);
  assert.equal((await call('ali', 'POST', `/loans/${loan}/review`, { rating: 1 })).status, 409);
  assert.equal((await get(`publicProfiles/${users.sara.uid}`)).ratingAvg, 4);
});

test('a payment that arrives after cancelling is refunded in full', async () => {
  const id = await bookId('Cosmos');
  const loan = (await call('ali', 'POST', '/loans', { bookId: id, days: 7 })).data.id;
  await call('bilal', 'POST', `/loans/${loan}/approve`);
  await call('ali', 'POST', `/loans/${loan}/checkout`);
  await call('ali', 'POST', `/loans/${loan}/cancel`);
  const session = [...sessions.values()].at(-1);
  session.status = 'completed';
  const hook = (event, secret = 'fake', age = 0) => {
    const body = JSON.stringify(event);
    const ts = Math.floor(Date.now() / 1000) - age;
    const h1 = createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');
    return fetch(`${base.replace('/api', '')}/webhooks/paddle`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Paddle-Signature': `ts=${ts};h1=${h1}` }, body }).then((r) => r.status);
  };
  const completed = { event_type: 'transaction.completed', data: { id: session.id } };
  assert.equal(await hook(completed, 'wrong'), 400);
  assert.equal(await hook(completed, 'fake', 3600), 400); // an old event cannot be replayed
  const before = refunds.length;
  const status = async () => (await get(`payments/${session.id}`)).status;

  // Paddle is down: the refund waits, and two admins retrying at once send it only once.
  paddleDown = true;
  assert.equal(await hook(completed), 200);
  assert.equal(await status(), 'refund_pending');
  paddleDown = false;
  await Promise.all([1, 2].map(() => call('admin', 'POST', `/admin/payments/${session.id}/retry-refund`)));
  assert.equal(await status(), 'refunded');
  assert.equal(refunds.length, before + 1);
  assert.equal(refunds.at(-1).type, 'full');

  // Paddle refuses it later: it returns to the admin's list and can be sent again.
  refunds.at(-1).status = 'rejected';
  assert.equal(await hook({ event_type: 'adjustment.updated', data: { transaction_id: session.id, action: 'refund', status: 'rejected' } }), 200);
  assert.equal(await status(), 'refund_pending');
  assert.equal((await call('admin', 'POST', `/admin/payments/${session.id}/retry-refund`)).status, 200);
  assert.equal(refunds.length, before + 2);
});

test('small loans are topped up to the smallest payment Paddle accepts', () => {
  assert.deepEqual(paymentLines({ deposit: 0, fee: 70, days: 14 }).map((l) => [l.key, l.cents]), [['fee', 25], ['minimum', 45]]);
  assert.deepEqual(paymentLines({ deposit: 2800, fee: 0, days: 7 }).map((l) => [l.key, l.cents]), [['deposit', 1000]]);
});

test('uploads: type, size and chat membership are checked', async () => {
  const conv = (await call('ali', 'POST', '/conversations', { userId: users.sara.uid })).data.id;
  assert.equal((await call('sara', 'POST', '/conversations', { userId: users.ali.uid })).data.id, conv);
  const file = { kind: 'chat', name: 'a.png', mime: 'image/png', size: 1000, conversationId: conv };
  assert.equal((await call('ali', 'POST', '/uploads/sign', { ...file, mime: 'text/html' })).status, 400);
  assert.equal((await call('ali', 'POST', '/uploads/sign', { ...file, size: 99e6 })).status, 400);
  assert.equal((await call('bilal', 'POST', '/uploads/sign', file)).status, 403);
  assert.equal((await call('ali', 'POST', '/uploads/sign', file)).status, 503); // Cloudinary is not set up in tests
  await db.doc('files/f1').set({ ownerId: users.ali.uid, status: 'ready', conversationId: conv, url: null, kind: 'chat' });
  assert.equal((await call('bilal', 'GET', '/files/f1/link')).status, 403);
});

test('moderation: hide, search, report, suspend', async () => {
  const id = await bookId('Rich Dad Poor Dad');
  await db.doc('reports/r1').set({ reporterId: users.ali.uid, targetType: 'book', targetId: id, targetLabel: 'Rich Dad', reason: 'Not a real copy', status: 'open' });
  assert.equal((await call('sara', 'POST', '/admin/reports/r1/resolve', { decision: 'hide_book' })).status, 403);
  assert.equal((await call('librarian', 'POST', '/admin/reports/r1/resolve', { decision: 'hide_book' })).status, 200);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!titles(await search('rich dad', 'hybrid')).includes('Rich Dad Poor Dad'));
  assert.equal((await call('librarian', 'POST', `/admin/books/${id}/restore`)).status, 200);
  assert.equal((await call('admin', 'POST', '/admin/announcements', { title: 'Hello all', html: '<p>Hi<script>1</script></p>' })).status, 201);
  assert.ok((await notes('bilal')).includes('Announcement'));
  assert.equal((await call('admin', 'PATCH', `/admin/users/${users.bilal.uid}`, { status: 'suspended' })).status, 200);
  assert.ok([401, 403].includes((await call('bilal', 'GET', '/search')).status));
});

test('account deletion', async () => {
  assert.equal((await call('sara', 'DELETE', '/me')).status, 204);
  assert.equal(await get(`users/${users.sara.uid}`), undefined);
  assert.ok((await db.collection('books').where('ownerId', '==', users.sara.uid).get()).empty);
  await assert.rejects(auth.getUser(users.sara.uid));
});
