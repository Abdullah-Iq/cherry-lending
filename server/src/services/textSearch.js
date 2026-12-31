import Fuse from 'fuse.js';
import MiniSearch from 'minisearch';

// Words that carry no meaning would match almost every description.
const STOP = new Set('a an and are as at by for from how i in into is it of on or that the their this to we what when while who with you your'.split(' '));
export const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const FUZZY_FIELDS = { title: 1, author: 0.9, categoryName: 0.7 };

/** Keyword and fuzzy search over an in-memory list of books. */
export class TextIndex {
  books = new Map();
  #keyword = new MiniSearch({
    fields: ['title', 'author', 'categoryName', 'descriptionText'],
    processTerm: (term) => (STOP.has(term.toLowerCase()) ? null : term.toLowerCase()),
    searchOptions: { boost: { title: 3, author: 2 } },
  });
  #fuzzy = null;

  set(id, book) { this.remove(id); this.books.set(id, { id, ...book }); this.#keyword.add({ id, ...book }); }
  remove(id) { if (this.books.delete(id)) this.#keyword.discard(id); this.#fuzzy = null; }

  /** Exact words, ranked with BM25 (rare words count more; title counts most). */
  keyword(q, limit) { return this.#keyword.search(q).slice(0, limit).map(({ id, score }) => ({ id, score })); }

  /** Each typed word is compared with each word of a title, author or category. */
  fuzzy(q, limit) {
    this.#fuzzy ??= new Fuse([...this.books.values()].flatMap((b) => Object.entries(FUZZY_FIELDS)
      .flatMap(([field, weight]) => words(b[field]).filter((w) => !STOP.has(w)).map((word) => ({ id: b.id, word, weight })))),
    { keys: ['word'], threshold: 0.35, includeScore: true });
    const typed = words(q).filter((w) => w.length >= 3 && !STOP.has(w));
    const totals = new Map();
    for (const word of typed) {
      const best = new Map();
      for (const { item, score } of this.#fuzzy.search(word)) {
        best.set(item.id, Math.max(best.get(item.id) ?? 0, (1 - score) * item.weight));
      }
      for (const [id, score] of best) totals.set(id, (totals.get(id) ?? 0) + score);
    }
    // A book needs a good match for about half of the words.
    return [...totals].map(([id, sum]) => ({ id, score: sum / typed.length }))
      .filter((r) => r.score >= 0.4).sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
