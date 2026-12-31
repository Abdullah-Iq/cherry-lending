import sanitizeHtml from 'sanitize-html';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { badRequest, conflict, forbidden, notFound } from '../middleware/errors.js';
import { bookText, embed } from './embeddings.js';
import { readyFileUrl } from './storage.js';

/** Rich text comes from users, so scripts and unsafe attributes are removed. */
export const cleanHtml = (html) => sanitizeHtml(html, {
  allowedTags: ['p', 'h2', 'h3', 'h4', 'strong', 'b', 'i', 'em', 'u', 'ul', 'ol', 'li', 'blockquote', 'a', 'br'],
  allowedAttributes: { a: ['href', 'target', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: { a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) },
});
// Tags become spaces so that words of neighbouring paragraphs do not join.
export const plainText = (html) => sanitizeHtml(html.replace(/</g, ' <'), { allowedTags: [], allowedAttributes: {} })
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

async function prepare(user, input) {
  const { coverFileId, ...fields } = input;
  const data = { ...fields };
  if (input.categoryId !== undefined) {
    const category = (await db.doc(`categories/${input.categoryId}`).get()).data();
    if (!category?.active) throw badRequest('Please choose a valid category.');
    data.categoryName = category.name;
  }
  if (input.descriptionHtml !== undefined) {
    data.descriptionHtml = cleanHtml(input.descriptionHtml);
    data.descriptionText = plainText(data.descriptionHtml);
  }
  if (coverFileId) data.coverUrl = await readyFileUrl(user.uid, coverFileId, 'cover');
  return data;
}

// The vector lives in its own collection so apps do not download 384 numbers per book.
async function saveVector(id, book) {
  await db.doc(`bookVectors/${id}`).set({ embedding: FieldValue.vector(await embed(bookText(book))) });
}

export async function createBook(user, input) {
  const data = {
    coverUrl: null, ...(await prepare(user, input)),
    ownerId: user.uid, ownerName: user.displayName, status: 'available',
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  };
  const ref = db.collection('books').doc();
  await saveVector(ref.id, data);
  await ref.set(data);
  return { id: ref.id };
}

async function owned(user, id) {
  const ref = db.doc(`books/${id}`);
  const book = (await ref.get()).data();
  if (!book) throw notFound('Book not found.');
  if (book.ownerId !== user.uid) throw forbidden();
  return { ref, book };
}

export async function updateBook(user, id, input) {
  const { ref, book } = await owned(user, id);
  const data = await prepare(user, input);
  await ref.update({ ...data, updatedAt: FieldValue.serverTimestamp() });
  if (['title', 'author', 'categoryName', 'descriptionText'].some((k) => data[k] !== undefined && data[k] !== book[k])) {
    await saveVector(id, { ...book, ...data });
  }
}

export async function deleteBook(user, id) {
  const { ref } = await owned(user, id);
  await db.runTransaction(async (tx) => {
    const book = (await tx.get(ref)).data();
    if (['reserved', 'on_loan'].includes(book?.status)) throw conflict('This book is on loan or reserved. Finish the loan first.');
    const open = await tx.get(db.collection('loans').where('bookId', '==', id).where('status', 'in', ['requested', 'approved', 'active']));
    if (open.docs.some((d) => d.data().status !== 'requested')) throw conflict('This book is on loan or reserved. Finish the loan first.');
    open.docs.forEach((d) => tx.update(d.ref, { status: 'declined' }));
    tx.delete(ref);
    tx.delete(db.doc(`bookVectors/${id}`));
  });
}
