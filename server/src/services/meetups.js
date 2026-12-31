import { FieldValue } from 'firebase-admin/firestore';
import { env } from '../config/env.js';
import { db } from '../config/firebase.js';
import { badRequest, conflict, forbidden, notFound } from '../middleware/errors.js';
import { releaseMeetup } from './loans.js';
import { notify } from './notify.js';
import { SLOT_MINUTES, localDate, slotsForDate } from './slots.js';

async function loadLoan(uid, loanId) {
  const loan = (await db.doc(`loans/${loanId}`).get()).data();
  if (!loan) throw notFound();
  if (!loan.participants.includes(uid)) throw forbidden();
  return loan;
}
const availabilityOf = async (uid) => (await db.doc(`publicProfiles/${uid}`).get()).data()?.availability ?? {};

export async function freeSlots(user, loanId, date) {
  const loan = await loadLoan(user.uid, loanId);
  const slots = slotsForDate(await availabilityOf(loan.ownerId), date, env.tzOffset).filter((s) => Date.parse(s) > Date.now());
  if (!slots.length) return [];
  const locks = await db.getAll(...slots.flatMap((s) => loan.participants.map((p) => db.doc(`meetupSlots/${p}_${s}`))));
  const taken = new Set(locks.filter((l) => l.exists).map((l) => l.data().startsAt));
  return slots.filter((s) => !taken.has(s));
}

/**
 * Conflict prevention: each person has one lock document per slot, named
 * "uid_time". The transaction creates both locks or none, so two people can
 * never book the same half hour with the same person.
 */
export async function bookMeetup(user, { loanId, purpose, startsAt, place }) {
  const loan = await loadLoan(user.uid, loanId);
  const needed = purpose === 'pickup' ? 'approved' : 'active';
  if (loan.status !== needed) throw conflict(`A ${purpose} meetup can only be booked while the loan is ${needed}.`);
  const start = new Date(startsAt).toISOString();
  if (Date.parse(start) <= Date.now()) throw badRequest('Please choose a time in the future.');
  const allowed = slotsForDate(await availabilityOf(loan.ownerId), localDate(start, env.tzOffset), env.tzOffset);
  if (!allowed.includes(start)) throw badRequest('The owner is not available at this time.');

  const ref = db.collection('meetups').doc();
  await db.runTransaction(async (tx) => {
    const lockRefs = loan.participants.map((p) => db.doc(`meetupSlots/${p}_${start}`));
    const locks = await tx.getAll(...lockRefs);
    if (locks.some((l) => l.exists)) throw conflict('This time has just been taken. Please choose another one.');
    const current = (await tx.get(db.doc(`loans/${loanId}`))).data();
    if (current.status !== needed) throw conflict('This loan has changed. Please refresh.');
    const existing = await tx.get(db.collection('meetups').where('loanId', '==', loanId).where('purpose', '==', purpose).where('status', '==', 'booked'));
    existing.docs.forEach((d) => releaseMeetup(tx, d)); // booking again = rescheduling
    lockRefs.forEach((r) => tx.set(r, { meetupId: ref.id, startsAt: start }));
    tx.set(ref, {
      loanId, bookTitle: loan.bookTitle, purpose, participants: loan.participants, bookedBy: user.uid, startsAt: start,
      endsAt: new Date(Date.parse(start) + SLOT_MINUTES * 60000).toISOString(), place, status: 'booked', createdAt: FieldValue.serverTimestamp(),
    });
    const other = loan.participants.find((p) => p !== user.uid);
    notify(other, { type: 'meetup', title: `${purpose === 'pickup' ? 'Pickup' : 'Return'} meetup booked`, body: `${user.displayName} booked a time for "${loan.bookTitle}" at ${place.name}.`, link: `/loan/${loanId}` }, tx);
  });
  return { id: ref.id };
}

export async function cancelMeetup(user, id) {
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(db.doc(`meetups/${id}`));
    if (!doc.exists) throw notFound();
    const meetup = doc.data();
    if (!meetup.participants.includes(user.uid)) throw forbidden();
    if (meetup.status !== 'booked') throw conflict('This meetup is already cancelled.');
    releaseMeetup(tx, doc);
    const other = meetup.participants.find((p) => p !== user.uid);
    notify(other, { type: 'meetup', title: 'Meetup cancelled', body: `${user.displayName} cancelled the meetup for "${meetup.bookTitle}".`, link: `/loan/${meetup.loanId}` }, tx);
  });
}
