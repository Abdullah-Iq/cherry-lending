import { Router } from 'express';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { badRequest, forbidden, notFound } from '../middleware/errors.js';
import { requireRole, requireUser, requireVerified } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { deleteAccount } from '../services/accounts.js';
import * as books from '../services/books.js';
import * as loans from '../services/loans.js';
import { ACTIONS } from '../services/loanMachine.js';
import * as meetups from '../services/meetups.js';
import * as payments from '../services/payments.js';
import * as places from '../services/places.js';
import { searchBooks } from '../services/search.js';
import * as storage from '../services/storage.js';
import adminRoutes from './admin.js';
import * as schema from './schemas.js';

export const api = Router();
api.use(requireUser); // everything below needs a valid Firebase ID token

// ---- account
api.delete('/me', async (req, res) => { await deleteAccount(req.user); res.status(204).end(); });

// ---- search and books
api.get('/search', validate(schema.search, 'query'), async (req, res) => res.json(await searchBooks(req.valid)));
api.post('/books', requireVerified, validate(schema.book), async (req, res) => res.status(201).json(await books.createBook(req.user, req.valid)));
api.patch('/books/:id', requireVerified, validate(schema.book.partial()), async (req, res) => { await books.updateBook(req.user, req.params.id, req.valid); res.json({ ok: true }); });
api.delete('/books/:id', async (req, res) => { await books.deleteBook(req.user, req.params.id); res.status(204).end(); });

// ---- loans
api.post('/loans', requireVerified, validate(schema.loanRequest), async (req, res) => res.status(201).json(await loans.requestLoan(req.user, req.valid)));
api.post('/loans/:id/review', requireVerified, validate(schema.review), async (req, res) => { await loans.reviewLoan(req.user, req.params.id, req.valid); res.status(201).json({ ok: true }); });
api.post('/loans/:id/checkout', requireVerified, async (req, res) => res.json(await payments.createCheckout(req.user, req.params.id)));
api.post('/loans/:id/verify-payment', async (req, res) => {
  const loan = (await db.doc(`loans/${req.params.id}`).get()).data();
  if (!loan) throw notFound();
  if (loan.borrowerId !== req.user.uid) throw forbidden();
  if (!loan.checkoutId) throw badRequest('No payment has been started.');
  res.json(await payments.verifyCheckout(loan.checkoutId));
});
api.post('/loans/:id/:action', requireVerified, async (req, res) => {
  if (!ACTIONS.includes(req.params.action)) throw notFound();
  await loans.changeLoan(req.user, req.params.id, req.params.action);
  res.json({ ok: true });
});

// ---- meetups
api.get('/meetups/slots', validate(schema.slots, 'query'), async (req, res) => res.json({ slots: await meetups.freeSlots(req.user, req.valid.loanId, req.valid.date) }));
api.post('/meetups', requireVerified, validate(schema.meetup), async (req, res) => res.status(201).json(await meetups.bookMeetup(req.user, req.valid)));
api.delete('/meetups/:id', async (req, res) => { await meetups.cancelMeetup(req.user, req.params.id); res.status(204).end(); });

// ---- conversations (messages themselves go directly to Firestore)
api.post('/conversations', requireVerified, validate(z.object({ userId: schema.id })), async (req, res) => {
  const other = req.valid.userId;
  if (other === req.user.uid) throw badRequest('You cannot chat with yourself.');
  const profile = (await db.doc(`publicProfiles/${other}`).get()).data();
  if (!profile) throw notFound('This user no longer exists.');
  const participants = [req.user.uid, other].sort();
  const ref = db.doc(`conversations/${participants.join('_')}`); // one chat per pair
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return;
    tx.set(ref, {
      participants, names: { [req.user.uid]: req.user.displayName, [other]: profile.displayName },
      lastMessage: null, unread: { [req.user.uid]: 0, [other]: 0 }, lastReadAt: {}, deliveredAt: {},
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
  });
  res.status(201).json({ id: ref.id });
});

// ---- files
api.post('/uploads/sign', requireVerified, validate(schema.upload), async (req, res) => res.status(201).json(await storage.signUpload(req.user.uid, req.valid)));
api.post('/uploads/:id/complete', async (req, res) => res.json(await storage.completeUpload(req.user.uid, req.params.id)));
api.get('/files/:id/link', async (req, res) => res.json({ url: await storage.fileLink(req.user.uid, req.params.id) }));

// ---- Google Places and Geocoding (the key stays on the server)
api.get('/places/search', validate(z.object({ q: z.string().trim().min(2).max(120) }), 'query'), async (req, res) => res.json({ places: await places.searchPlaces(req.valid.q) }));
api.get('/places/reverse', validate(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }), 'query'),
  async (req, res) => res.json({ place: await places.reverseGeocode(req.valid.lat, req.valid.lng) }));

api.use('/admin', requireRole('librarian', 'admin'), adminRoutes);
