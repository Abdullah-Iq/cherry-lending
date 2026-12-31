import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { auth, db } from '../config/firebase.js';
import { badRequest, conflict, notFound } from '../middleware/errors.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { cleanHtml } from '../services/books.js';
import { logActivity, notify } from '../services/notify.js';
import { sendRefund } from '../services/payments.js';
import * as schema from './schemas.js';

const router = Router(); // already limited to librarians and admins
const adminOnly = requireRole('admin');
const count = async (query) => (await query.count().get()).data().count;

router.get('/stats', async (_req, res) => {
  const col = (name) => db.collection(name);
  const [users, books, activeLoans, openReports, returned, refundsWaiting] = await Promise.all([
    count(col('users')), count(col('books')), count(col('loans').where('status', '==', 'active')),
    count(col('reports').where('status', '==', 'open')), count(col('loans').where('status', '==', 'returned')),
    count(col('payments').where('status', '==', 'refund_pending')),
  ]);
  res.json({ users, books, activeLoans, openReports, returned, refundsWaiting });
});

router.patch('/users/:id', adminOnly, validate(schema.userChange), async (req, res) => {
  const { id } = req.params;
  if (id === req.user.uid) throw badRequest('You cannot change your own role or status.');
  const ref = db.doc(`users/${id}`);
  const user = (await ref.get()).data();
  if (!user) throw notFound('User not found.');
  await ref.update(req.valid);
  if (req.valid.status) {
    await auth.updateUser(id, { disabled: req.valid.status === 'suspended' });
    if (req.valid.status === 'suspended') await auth.revokeRefreshTokens(id);
  }
  await logActivity(req.user, 'user.update', `${user.displayName}: ${Object.values(req.valid).join(', ')}`);
  res.json({ ok: true });
});

router.post('/books/:id/:action', async (req, res) => {
  const { id, action } = req.params;
  if (!['hide', 'restore'].includes(action)) throw notFound();
  await setHidden(req.user, id, action === 'hide');
  res.json({ ok: true });
});

async function setHidden(actor, id, hidden) {
  const ref = db.doc(`books/${id}`);
  await db.runTransaction(async (tx) => {
    const book = (await tx.get(ref)).data();
    if (!book) throw notFound('Book not found.');
    if (hidden === (book.status === 'hidden')) throw conflict('Nothing to change.');
    // Remember the old status, so that restoring a book on loan does not make it "available".
    let status = 'hidden';
    if (!hidden) {
      const open = await tx.get(db.collection('loans').where('bookId', '==', id).where('status', 'in', ['approved', 'active']));
      status = open.empty ? 'available' : open.docs[0].data().status === 'active' ? 'on_loan' : 'reserved';
    }
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    notify(book.ownerId, { type: 'moderation', title: hidden ? 'Listing hidden' : 'Listing restored', body: `"${book.title}" was ${hidden ? 'hidden by a librarian' : 'restored'}.`, link: `/book/${id}` }, tx);
    logActivity(actor, hidden ? 'book.hide' : 'book.restore', book.title, tx);
  });
}

router.post('/reports/:id/resolve', validate(schema.reportDecision), async (req, res) => {
  const ref = db.doc(`reports/${req.params.id}`);
  const report = (await ref.get()).data();
  if (!report) throw notFound();
  if (report.status !== 'open') throw conflict('This report is already closed.');
  if (req.valid.decision === 'hide_book') {
    if (report.targetType !== 'book') throw badRequest('Only a book can be hidden.');
    await setHidden(req.user, report.targetId, true).catch((err) => { if (err.status !== 409) throw err; });
  }
  await ref.update({ status: req.valid.decision === 'dismiss' ? 'dismissed' : 'resolved', resolvedBy: req.user.uid, resolvedAt: FieldValue.serverTimestamp() });
  await notify(report.reporterId, { type: 'moderation', title: 'Report reviewed', body: `Thank you. Your report about "${report.targetLabel}" was reviewed.` });
  await logActivity(req.user, `report.${req.valid.decision}`, report.targetLabel);
  res.json({ ok: true });
});

router.post('/announcements', adminOnly, validate(schema.announcement), async (req, res) => {
  const ref = await db.collection('announcements').add({ title: req.valid.title, html: cleanHtml(req.valid.html), authorName: req.user.displayName, createdAt: FieldValue.serverTimestamp() });
  const users = await db.collection('users').where('status', '==', 'active').select().get();
  const writer = db.bulkWriter();
  users.docs.forEach((u) => writer.create(db.collection('notifications').doc(), { userId: u.id, type: 'announcement', title: 'Announcement', body: req.valid.title, link: '/', read: false, createdAt: FieldValue.serverTimestamp() }));
  await writer.close();
  await logActivity(req.user, 'announcement.create', req.valid.title);
  res.status(201).json({ id: ref.id });
});
router.delete('/announcements/:id', adminOnly, async (req, res) => { await db.doc(`announcements/${req.params.id}`).delete(); res.status(204).end(); });

router.post('/payments/:id/retry-refund', adminOnly, async (req, res) => { await sendRefund(req.params.id); res.json({ ok: true }); });

export default router;
