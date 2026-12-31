import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { ApiError, badRequest, conflict, forbidden, notFound } from '../middleware/errors.js';
import { nextStatus, priceLoan, refundFor } from './loanMachine.js';
import { logActivity, notify } from './notify.js';
import { sendRefund } from './payments.js';

const now = () => FieldValue.serverTimestamp();

export async function requestLoan(user, { bookId, days, note }) {
  const ref = db.collection('loans').doc();
  return db.runTransaction(async (tx) => {
    const book = (await tx.get(db.doc(`books/${bookId}`))).data();
    if (!book || book.status === 'hidden') throw notFound('This book is no longer listed.');
    if (book.ownerId === user.uid) throw badRequest('You cannot borrow your own book.');
    if (book.status !== 'available') throw conflict('This book is not available right now.');
    if (days > book.maxDays) throw badRequest(`This book can be borrowed for at most ${book.maxDays} days.`);
    const open = await tx.get(db.collection('loans').where('bookId', '==', bookId)
      .where('borrowerId', '==', user.uid).where('status', '==', 'requested').limit(1));
    if (!open.empty) throw conflict('You have already requested this book.');
    const price = priceLoan(book, days);
    tx.set(ref, {
      bookId, bookTitle: book.title, bookCover: book.coverUrl ?? null,
      ownerId: book.ownerId, ownerName: book.ownerName, borrowerId: user.uid, borrowerName: user.displayName,
      participants: [book.ownerId, user.uid], days, note, ...price,
      status: 'requested', paymentStatus: price.total > 0 ? 'unpaid' : 'not_required',
      dueDate: null, createdAt: now(), updatedAt: now(),
    });
    notify(book.ownerId, { type: 'loan', title: 'New borrow request', body: `${user.displayName} wants to borrow "${book.title}" for ${days} days.`, link: `/loan/${ref.id}` }, tx);
    return { id: ref.id };
  });
}

const MESSAGES = {
  approve: ['Request approved', (l) => `${l.ownerName} approved your request for "${l.bookTitle}".`],
  decline: ['Request declined', (l) => `${l.ownerName} declined your request for "${l.bookTitle}".`],
  cancel: ['Loan cancelled', (l) => `The loan of "${l.bookTitle}" was cancelled.`],
  handover: ['Enjoy your book', (l) => `You now have "${l.bookTitle}". Please return it on time.`],
  return: ['Book returned', (l) => `"${l.bookTitle}" is back with its owner. Leave a review!`],
};

export async function changeLoan(user, loanId, action) {
  const loanRef = db.doc(`loans/${loanId}`);
  const refundId = await db.runTransaction(async (tx) => {
    const loan = (await tx.get(loanRef)).data();
    if (!loan) throw notFound();
    const step = nextStatus(loan, action, user.uid);
    if (step.error) throw new ApiError(step.status, step.error);
    const bookRef = db.doc(`books/${loan.bookId}`);
    const book = (await tx.get(bookRef)).data();

    // Firestore transactions need every read before the first write.
    const others = action === 'approve'
      ? await tx.get(db.collection('loans').where('bookId', '==', loan.bookId).where('status', '==', 'requested')) : null;
    const meetups = action === 'cancel'
      ? await tx.get(db.collection('meetups').where('loanId', '==', loanId).where('status', '==', 'booked')) : null;

    if (action === 'approve' && book?.status !== 'available') throw conflict('This book is not available right now.');

    const update = { status: step.to, updatedAt: now() };
    if (action === 'handover') update.dueDate = new Date(Date.now() + loan.days * 86400000);
    if (action === 'return') update.returnedAt = now();

    const refund = refundFor(loan, action);
    if (refund > 0) {
      update.paymentStatus = 'refunded';
      tx.update(db.doc(`payments/${loan.paymentId}`), { status: 'refund_pending', refundAmount: refund });
    }
    tx.update(loanRef, update);

    // A moderator may have hidden the book in the meantime; do not unhide it.
    if (book && book.status !== 'hidden') {
      const bookStatus = { approve: 'reserved', handover: 'on_loan', return: 'available', cancel: loan.status === 'approved' ? 'available' : null }[action];
      if (bookStatus) tx.update(bookRef, { status: bookStatus, updatedAt: now() });
    }
    others?.docs.filter((d) => d.id !== loanId).forEach((d) => {
      tx.update(d.ref, { status: 'declined', updatedAt: now() });
      notify(d.data().borrowerId, { type: 'loan', title: 'Request declined', body: `"${loan.bookTitle}" was lent to someone else.`, link: `/loan/${d.id}` }, tx);
    });
    meetups?.docs.forEach((d) => releaseMeetup(tx, d));

    const [title, body] = MESSAGES[action];
    const receiver = user.uid === loan.ownerId ? loan.borrowerId : loan.ownerId;
    notify(receiver, { type: 'loan', title, body: body(loan), link: `/loan/${loanId}` }, tx);
    logActivity(user, `loan.${action}`, loan.bookTitle, tx);
    return refund > 0 ? loan.paymentId : null;
  });
  // Money moves only after the database change is safely saved.
  if (refundId) await sendRefund(refundId).catch((err) => console.error('Refund waiting for a retry:', err.message));
}

export function releaseMeetup(tx, meetupDoc) {
  const { participants, startsAt } = meetupDoc.data();
  tx.update(meetupDoc.ref, { status: 'cancelled', updatedAt: now() });
  for (const uid of participants) tx.delete(db.doc(`meetupSlots/${uid}_${startsAt}`));
}

export async function reviewLoan(user, loanId, { rating, comment }) {
  await db.runTransaction(async (tx) => {
    const loan = (await tx.get(db.doc(`loans/${loanId}`))).data();
    if (!loan) throw notFound();
    if (!loan.participants.includes(user.uid)) throw forbidden();
    if (loan.status !== 'returned') throw conflict('You can review after the book is returned.');
    const reviewRef = db.doc(`reviews/${loanId}_${user.uid}`);
    if ((await tx.get(reviewRef)).exists) throw conflict('You have already reviewed this loan.');
    const revieweeId = loan.participants.find((p) => p !== user.uid);
    const profileRef = db.doc(`publicProfiles/${revieweeId}`);
    const profile = (await tx.get(profileRef)).data();
    tx.set(reviewRef, { loanId, bookId: loan.bookId, bookTitle: loan.bookTitle, reviewerId: user.uid, reviewerName: user.displayName, revieweeId, rating, comment, createdAt: now() });
    if (profile) {
      const count = profile.ratingCount + 1;
      tx.update(profileRef, { ratingCount: count, ratingAvg: (profile.ratingAvg * profile.ratingCount + rating) / count });
    }
    notify(revieweeId, { type: 'review', title: 'New review', body: `${user.displayName} gave you ${rating} out of 5.`, link: `/user/${revieweeId}` }, tx);
  });
}

/** Runs every hour: one reminder for each loan that is past its due date. */
export async function remindOverdue() {
  const snap = await db.collection('loans').where('status', '==', 'active').where('dueDate', '<', new Date()).get();
  for (const doc of snap.docs) {
    const loan = doc.data();
    if (loan.overdueNotified) continue;
    await doc.ref.update({ overdueNotified: true });
    await notify(loan.borrowerId, { type: 'loan', title: 'Book overdue', body: `Please return "${loan.bookTitle}" to ${loan.ownerName}.`, link: `/loan/${doc.id}` });
    await notify(loan.ownerId, { type: 'loan', title: 'Book overdue', body: `"${loan.bookTitle}" has not been returned yet.`, link: `/loan/${doc.id}` });
  }
}
