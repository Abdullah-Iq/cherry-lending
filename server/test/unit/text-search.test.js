import assert from 'node:assert/strict';
import { test } from 'node:test';
import { books } from '../../scripts/seed-data.js';
import { TextIndex } from '../../src/services/textSearch.js';

const index = new TextIndex();
books.forEach(([, title, author, categoryName, , , , , descriptionText]) => index.set(title, { title, author, categoryName, descriptionText }));
const keyword = (q) => index.keyword(q, 10).map((r) => r.id);
const fuzzy = (q) => index.fuzzy(q, 10).map((r) => r.id);

test('keyword needs exact words and ignores filler words', () => {
  assert.equal(keyword('hobbit')[0], 'The Hobbit');
  assert.deepEqual(keyword('hobit'), []);
  assert.deepEqual(keyword('and the of'), []);
});
test('fuzzy accepts typos and partial words', () => {
  for (const [typed, title] of [['hobit', 'The Hobbit'], ['algoritms cormn', 'Introduction to Algorithms'], ['harry poter', "Harry Potter and the Philosopher's Stone"], ['atomc habbits', 'Atomic Habits'], ['agata cristie', 'And Then There Were None'], ['algor', 'Introduction to Algorithms'], ['sapien', 'Sapiens']]) {
    assert.equal(fuzzy(typed)[0], title, typed);
  }
  assert.deepEqual(fuzzy('zxqv blorp'), []);
});
test('removed books disappear from both', () => {
  index.remove('Sapiens');
  assert.ok(!keyword('sapiens').length && !fuzzy('sapiens').includes('Sapiens'));
});
