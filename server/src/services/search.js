import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { embed } from './embeddings.js';
import { fuse } from './ranking.js';
import { TextIndex } from './textSearch.js';

// Keyword and fuzzy search run on an in-memory copy of the catalogue that a
// Firestore listener keeps up to date. Semantic search runs in Firestore.
const index = new TextIndex();
const { books } = index;
let ready;

export function startSearchIndex() {
  ready ??= new Promise((resolve, reject) => {
    db.collection('books').onSnapshot((snap) => {
      for (const change of snap.docChanges()) {
        const data = change.doc.data();
        if (change.type === 'removed' || data.status === 'hidden') index.remove(change.doc.id);
        else index.set(change.doc.id, data);
      }
      resolve();
    }, (err) => { console.error('Search index listener stopped:', err.message); ready = undefined; reject(err); });
  });
  return ready;
}

const CANDIDATES = 30;
// Cosine similarity below this is "not really related" for this model.
export const MIN_SIMILARITY = 0.25;

async function semanticSearch(q) {
  const snap = await db.collection('bookVectors').findNearest({
    vectorField: 'embedding', queryVector: FieldValue.vector(await embed(q)),
    limit: CANDIDATES, distanceMeasure: 'COSINE', distanceResultField: 'distance',
  }).get();
  return snap.docs.map((d) => ({ id: d.id, score: 1 - d.get('distance') }))
    .filter((r) => r.score >= MIN_SIMILARITY && books.has(r.id));
}

const matchesFilters = (b, f) =>
  (!f.categories.length || f.categories.includes(b.categoryId))
  && (f.minDeposit === undefined || b.deposit >= f.minDeposit)
  && (f.maxDeposit === undefined || b.deposit <= f.maxDeposit)
  && (!f.city || b.city.toLowerCase() === f.city.toLowerCase())
  && (!f.available || b.status === 'available');

const millis = (b) => b.createdAt?.toMillis?.() ?? 0;
const SORTS = {
  newest: (a, b) => millis(b.book) - millis(a.book),
  deposit_asc: (a, b) => a.book.deposit - b.book.deposit,
  deposit_desc: (a, b) => b.book.deposit - a.book.deposit,
};

export async function searchBooks({ q, mode, sort, page, pageSize, ...filters }) {
  await startSearchIndex();
  const warnings = [];
  let ranked;
  if (!q) {
    ranked = [...books.keys()].map((id) => ({ id, score: 0, matches: {} }));
    if (sort === 'relevance') sort = 'newest';
  } else {
    const lists = {};
    if (mode === 'hybrid' || mode === 'keyword') lists.keyword = index.keyword(q, CANDIDATES);
    if (mode === 'hybrid' || mode === 'fuzzy') lists.fuzzy = index.fuzzy(q, CANDIDATES);
    if (mode === 'hybrid' || mode === 'semantic') {
      try { lists.semantic = await semanticSearch(q); }
      catch (err) {
        console.error('Semantic search failed:', err.message);
        warnings.push('Semantic search is unavailable right now, so results use text matching only.');
      }
    }
    ranked = fuse(lists);
  }
  const items = ranked.map((r) => ({ ...r, book: books.get(r.id) })).filter((r) => r.book && matchesFilters(r.book, filters));
  if (SORTS[sort]) items.sort(SORTS[sort]);
  const start = (page - 1) * pageSize;
  return {
    total: items.length, page, pageSize, warnings,
    results: items.slice(start, start + pageSize).map(({ id, score, matches, book }) => ({
      id, score: Number(score.toFixed(5)), matches,
      book: { ...book, createdAt: millis(book), updatedAt: undefined },
    })),
  };
}
