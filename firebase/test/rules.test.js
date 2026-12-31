// Proves that Firestore itself refuses what the app must never do.
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env;
const as = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@x.test`, email_verified: verified }).firestore();
const profile = (role = 'member', status = 'active') => ({ displayName: 'N', role, status, email: 'e' });
const message = (senderId, extra = {}) => ({ senderId, text: 'hi 😀', attachment: null, createdAt: serverTimestamp(), editedAt: null, deleted: false, ...extra });

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    for (const u of ['ali', 'sara', 'bilal']) { await put(`users/${u}`, profile()); await put(`publicProfiles/${u}`, { displayName: u, bio: '', ratingAvg: 0, ratingCount: 0 }); }
    await put('users/lib', profile('librarian')); await put('users/boss', profile('admin')); await put('users/banned', profile('member', 'suspended'));
    await put('books/b1', { ownerId: 'ali', status: 'available' }); await put('books/hid', { ownerId: 'ali', status: 'hidden' });
    await put('loans/l1', { participants: ['ali', 'sara'], status: 'requested' });
    await put('conversations/c1', { participants: ['ali', 'sara'], unread: { ali: 0, sara: 0 }, lastReadAt: {}, deliveredAt: {} });
    await put('conversations/c1/messages/old', { senderId: 'sara', text: 'x', attachment: null, deleted: false, editedAt: null });
    await put('files/f1', { ownerId: 'ali', conversationId: 'c1', status: 'ready' });
    await put('files/f2', { ownerId: 'sara', conversationId: 'c1', status: 'ready' });
    await put('notifications/n1', { userId: 'ali', title: 't', read: false });
    await put('bookVectors/b1', { x: 1 });
  });
});
after(() => env.cleanup());

test('signed-out and suspended people see nothing', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'books/b1')));
  await assertFails(getDoc(doc(as('banned'), 'books/b1')));
});
test('users are private; admins can read them', async () => {
  await assertSucceeds(getDoc(doc(as('ali'), 'users/ali')));
  await assertFails(getDoc(doc(as('ali'), 'users/sara')));
  await assertFails(getDocs(collection(as('lib'), 'users')));
  await assertSucceeds(getDocs(collection(as('boss'), 'users')));
  await assertSucceeds(getDoc(doc(as('ali'), 'publicProfiles/sara')));
});
test('sign-up cannot create an admin or use another UID', async () => {
  const fresh = { displayName: 'New', email: 'new@x.test', phone: '', city: 'L', photoURL: null, role: 'member', status: 'active', createdAt: serverTimestamp() };
  await assertFails(setDoc(doc(as('new'), 'users/new'), { ...fresh, role: 'admin' }));
  await assertFails(setDoc(doc(as('new'), 'users/new'), { ...fresh, password: 'x' }));
  await assertFails(setDoc(doc(as('new'), 'users/other'), fresh));
  await assertSucceeds(setDoc(doc(as('new', false), 'users/new'), fresh));
});
test('nobody can raise their own role or rating', async () => {
  await assertSucceeds(updateDoc(doc(as('ali'), 'users/ali'), { displayName: 'Ali' }));
  await assertFails(updateDoc(doc(as('ali'), 'users/ali'), { role: 'admin' }));
  await assertFails(updateDoc(doc(as('banned'), 'users/banned'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('ali'), 'publicProfiles/ali'), { ratingAvg: 5 }));
});
test('books, loans and vectors are read-only for apps', async () => {
  await assertFails(updateDoc(doc(as('ali'), 'books/b1'), { status: 'x' }));
  await assertFails(updateDoc(doc(as('ali'), 'loans/l1'), { status: 'approved' }));
  await assertFails(getDoc(doc(as('bilal'), 'loans/l1')));
  await assertSucceeds(getDoc(doc(as('sara'), 'loans/l1')));
  await assertFails(getDoc(doc(as('ali'), 'bookVectors/b1')));
  await assertFails(getDoc(doc(as('sara'), 'books/hid')));
  await assertSucceeds(getDoc(doc(as('ali'), 'books/hid')));
  await assertSucceeds(getDocs(query(collection(as('sara'), 'books'), where('status', 'in', ['available', 'reserved', 'on_loan']))));
});
test('only staff manage categories', async () => {
  const c = { name: 'Art', active: true, createdAt: serverTimestamp() };
  await assertFails(setDoc(doc(as('ali'), 'categories/art'), c));
  await assertSucceeds(setDoc(doc(as('lib'), 'categories/art'), c));
  await assertSucceeds(updateDoc(doc(as('lib'), 'categories/art'), { active: false }));
});
test('chat: members only, no impersonation, own files only', async () => {
  const db = as('ali'); const m = (d, id) => doc(d, `conversations/c1/messages/${id}`);
  await assertSucceeds(setDoc(m(db, '1'), message('ali')));
  await assertFails(setDoc(m(db, '2'), message('sara')));
  await assertFails(setDoc(m(as('bilal'), '3'), message('bilal')));
  await assertFails(getDocs(collection(as('bilal'), 'conversations/c1/messages')));
  await assertFails(getDoc(doc(as('boss'), 'conversations/c1/messages/old')));
  await assertFails(setDoc(m(as('ali', false), '4'), message('ali')));
  await assertFails(setDoc(m(db, '5'), message('ali', { text: '' })));
  await assertSucceeds(setDoc(m(db, '6'), message('ali', { text: '', attachment: { fileId: 'f1', name: 'a' } })));
  await assertFails(setDoc(m(db, '7'), message('ali', { attachment: { fileId: 'f2' } })));
  await assertFails(updateDoc(m(db, 'old'), { text: 'edited', editedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(m(db, '1'), { text: 'edited', editedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(m(db, '1'), { text: '', attachment: null, deleted: true }));
  await assertFails(updateDoc(m(db, '1'), { text: 'back', editedAt: serverTimestamp() }));
});
test('chat: sending updates the unread count, and read ticks cannot be faked', async () => {
  const db = as('ali'); const batch = writeBatch(db); const conv = doc(db, 'conversations/c1');
  batch.set(doc(db, 'conversations/c1/messages/9'), message('ali'));
  batch.update(conv, { lastMessage: { text: 'hi', senderId: 'ali' }, 'unread.sara': increment(1), updatedAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  await assertSucceeds(updateDoc(conv, { 'lastReadAt.ali': serverTimestamp(), 'unread.ali': 0 }));
  await assertFails(updateDoc(conv, { 'lastReadAt.sara': serverTimestamp() }));
  await assertFails(updateDoc(conv, { participants: ['ali', 'bilal'] }));
});
test('whiteboard, notifications, reports, activity', async () => {
  const shape = { json: '{}', by: 'ali', updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('ali'), 'conversations/c1/shapes/s'), shape));
  await assertFails(setDoc(doc(as('bilal'), 'conversations/c1/shapes/s'), { ...shape, by: 'bilal' }));
  await assertSucceeds(updateDoc(doc(as('ali'), 'notifications/n1'), { read: true }));
  await assertFails(updateDoc(doc(as('ali'), 'notifications/n1'), { title: 'x' }));
  await assertFails(deleteDoc(doc(as('sara'), 'notifications/n1')));
  const report = { reporterId: 'ali', targetType: 'book', targetId: 'b1', targetLabel: 'B', reason: 'wrong book', status: 'open', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(as('ali'), 'reports/r'), report));
  await assertFails(setDoc(doc(as('sara'), 'reports/r2'), report));
  await assertFails(getDocs(collection(as('ali'), 'activity')));
  await assertSucceeds(getDocs(collection(as('lib'), 'activity')));
});
