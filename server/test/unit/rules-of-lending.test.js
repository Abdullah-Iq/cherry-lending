import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStatus, priceLoan, refundFor } from '../../src/services/loanMachine.js';
import { fuse } from '../../src/services/ranking.js';
import { localDate, slotsForDate } from '../../src/services/slots.js';

const loan = { ownerId: 'o', borrowerId: 'b', status: 'requested', total: 0, paymentStatus: 'not_required' };

test('only the owner approves, and only once', () => {
  assert.equal(nextStatus(loan, 'approve', 'o').to, 'approved');
  assert.equal(nextStatus(loan, 'approve', 'b').status, 403);
  assert.equal(nextStatus(loan, 'approve', 'stranger').status, 403);
  assert.equal(nextStatus({ ...loan, status: 'approved' }, 'approve', 'o').status, 409);
});
test('an unpaid book is not handed over', () => {
  const l = { ...loan, status: 'approved', total: 100, paymentStatus: 'unpaid' };
  assert.equal(nextStatus(l, 'handover', 'o').status, 409);
  assert.equal(nextStatus({ ...l, paymentStatus: 'paid' }, 'handover', 'o').to, 'active');
});
test('an active loan cannot be cancelled', () => assert.equal(nextStatus({ ...loan, status: 'active' }, 'cancel', 'b').status, 409));
test('fees are per started week', () => {
  assert.deepEqual(priceLoan({ feePerWeek: 100, deposit: 500 }, 8), { fee: 200, deposit: 500, total: 700 });
  assert.equal(priceLoan({ feePerWeek: 100, deposit: 0 }, 7).total, 100);
});
test('refunds: all on cancel, deposit on return, nothing if unpaid', () => {
  const paid = { paymentStatus: 'paid', total: 700, deposit: 500 };
  assert.equal(refundFor(paid, 'cancel'), 700);
  assert.equal(refundFor(paid, 'return'), 500);
  assert.equal(refundFor({ ...paid, paymentStatus: 'unpaid' }, 'cancel'), 0);
});
test('a book found by several methods beats a book found by one', () => {
  const r = fuse({ keyword: [{ id: 'a', score: 9 }], fuzzy: [{ id: 'b', score: 1 }], semantic: [{ id: 'c', score: 1 }, { id: 'b', score: 0.9 }] });
  assert.equal(r[0].id, 'b');
  assert.deepEqual(Object.keys(r[0].matches), ['fuzzy', 'semantic']);
});
test('slots follow local time and the weekday', () => {
  const slots = slotsForDate({ 1: { from: '10:00', to: '11:00' } }, '2027-01-04', 300); // a Monday
  assert.deepEqual(slots, ['2027-01-04T05:00:00.000Z', '2027-01-04T05:30:00.000Z']);
  assert.deepEqual(slotsForDate({ 1: { from: '10:00', to: '11:00' } }, '2027-01-05', 300), []);
  assert.equal(localDate('2027-01-04T20:00:00.000Z', 300), '2027-01-05');
});
