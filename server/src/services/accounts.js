import { auth, db } from '../config/firebase.js';
import { ApiError, conflict } from '../middleware/errors.js';
import { deleteBook } from './books.js';
import { deleteFile } from './storage.js';

/** Deletes a person's private data. Finished loans and chat history stay for the other person, without the name. */
export async function deleteAccount(user) {
  // Same rule Firebase uses: a stolen, old session must not be able to do this.
  if (Date.now() / 1000 - user.authTime > 300) throw new ApiError(401, 'Please sign in again before deleting your account.');
  const mine = await db.collection('loans').where('participants', 'array-contains', user.uid).get();
  if (mine.docs.some((d) => ['approved', 'active'].includes(d.data().status))) {
    throw conflict('Finish or cancel your open loans before deleting your account.');
  }
  const books = await db.collection('books').where('ownerId', '==', user.uid).get();
  for (const b of books.docs) await deleteBook(user, b.id);

  const batch = db.bulkWriter();
  for (const d of mine.docs) {
    const loan = d.data();
    batch.update(d.ref, {
      ...(loan.ownerId === user.uid ? { ownerName: 'Deleted user' } : { borrowerName: 'Deleted user' }),
      ...(loan.status === 'requested' ? { status: 'cancelled' } : {}),
    });
  }
  const convs = await db.collection('conversations').where('participants', 'array-contains', user.uid).get();
  convs.docs.forEach((d) => batch.update(d.ref, { [`names.${user.uid}`]: 'Deleted user' }));
  const reviews = await db.collection('reviews').where('reviewerId', '==', user.uid).get();
  reviews.docs.forEach((d) => batch.update(d.ref, { reviewerName: 'Deleted user' }));
  const notes = await db.collection('notifications').where('userId', '==', user.uid).get();
  notes.docs.forEach((d) => batch.delete(d.ref));
  await batch.close();

  const files = await db.collection('files').where('ownerId', '==', user.uid).get();
  for (const f of files.docs) await deleteFile(f.id);
  await db.doc(`publicProfiles/${user.uid}`).delete();
  await auth.deleteUser(user.uid);
  await db.doc(`users/${user.uid}`).delete();
}
