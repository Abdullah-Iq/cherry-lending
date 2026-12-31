import { FieldValue } from 'firebase-admin/firestore';
import { auth, db } from '../config/firebase.js';
import { createBook } from './books.js';
import { books, categories, people } from '../../scripts/seed-data.js';

const now = () => FieldValue.serverTimestamp();
const weekdays = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { from: '10:00', to: '17:00' }]));

/** Creates the sample accounts, categories and books. Safe to run again: existing data is kept. */
export async function seed(password) {
  const users = {};
  for (const p of people) {
    let account;
    try { account = await auth.getUserByEmail(p.email); }
    catch { account = await auth.createUser({ email: p.email, password, displayName: p.displayName, emailVerified: true }); }
    users[p.key] = { uid: account.uid, displayName: p.displayName };
    if ((await db.doc(`users/${account.uid}`).get()).exists) continue;
    await db.doc(`users/${account.uid}`).set({ displayName: p.displayName, email: p.email, phone: '', city: p.city, photoURL: null, role: p.role, status: 'active', createdAt: now() });
    await db.doc(`publicProfiles/${account.uid}`).set({ displayName: p.displayName, photoURL: null, city: p.city, bio: p.bio, availability: weekdays, ratingAvg: 0, ratingCount: 0 });
  }
  const slug = (name) => name.toLowerCase().replace(/\W+/g, '-');
  for (const name of categories) await db.doc(`categories/${slug(name)}`).set({ name, active: true, createdAt: now() });

  if ((await db.collection('books').limit(1).get()).empty) {
    for (const [owner, title, author, category, condition, deposit, feePerWeek, maxDays, text] of books) {
      await createBook(users[owner], {
        title, author, categoryId: slug(category), condition, deposit, feePerWeek, maxDays,
        city: people.find((p) => p.key === owner).city, descriptionHtml: `<p>${text}</p>`,
      });
    }
    await db.collection('announcements').add({ title: 'Welcome to Cherry', html: '<p>Lend a book, <strong>borrow a book</strong>, meet a reader.</p>', authorName: 'Hina Tariq', createdAt: now() });
  }
  return users;
}
