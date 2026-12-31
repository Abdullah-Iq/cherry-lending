import { FieldValue } from 'firebase-admin/firestore';
import { env } from '../config/env.js';
import { db } from '../config/firebase.js';
import { ApiError, conflict, forbidden, notConfigured, notFound } from '../middleware/errors.js';
import { notify } from './notify.js';
import { paddle, validSignature } from './paddle.js';

/** Paddle cannot charge rupees and has a minimum payment, so the sandbox charges US cents at a fixed test rate. */
const MIN_CENTS = 70;
export function paymentLines(loan) {
  const cents = (rupees) => Math.round((rupees * 100) / env.pkrPerUsd);
  const lines = [];
  if (loan.deposit) lines.push({ key: 'deposit', name: 'Refundable deposit', cents: cents(loan.deposit) });
  if (loan.fee) lines.push({ key: 'fee', name: `Lending fee (${loan.days} days)`, cents: cents(loan.fee) });
  const missing = MIN_CENTS - lines.reduce((sum, l) => sum + l.cents, 0);
  if (missing > 0) lines.push({ key: 'minimum', name: 'Top-up to the smallest test payment', cents: missing });
  return lines;
}
const payUrl = (id) => `${env.serverUrl}/pay?_ptxn=${id}`;

export async function createCheckout(user, loanId) {
  const loanRef = db.doc(`loans/${loanId}`);
  const loan = (await loanRef.get()).data();
  if (!loan) throw notFound();
  if (loan.borrowerId !== user.uid) throw forbidden();
  if (loan.status !== 'approved' || loan.paymentStatus !== 'unpaid') throw conflict('This loan is not waiting for a payment.');
  // Pressing Pay twice opens the same payment again, so nobody pays twice.
  if (loan.checkoutId) {
    if ((await verifyCheckout(loan.checkoutId)).paid) throw conflict('This loan is already paid.');
    return { url: payUrl(loan.checkoutId) };
  }
  // The amount comes from our database, never from the app. Card details are
  // typed in Paddle's own frame and never reach this server.
  const lines = paymentLines(loan);
  const chargedCents = lines.reduce((sum, l) => sum + l.cents, 0);
  const transaction = await paddle('POST', '/transactions', {
    currency_code: 'USD', custom_data: { loanId },
    // One item with a fixed quantity: with several, Paddle's window lets the payer remove the deposit.
    items: [{ quantity: 1, price: {
      name: lines.map((l) => `${l.name} $${(l.cents / 100).toFixed(2)}`).join(' + '), description: `Loan ${loanId}`,
      quantity: { minimum: 1, maximum: 1 }, tax_mode: 'internal', // tax is inside the price, so the total is exact
      unit_price: { amount: String(chargedCents), currency_code: 'USD' },
      product: { name: `Borrow: ${loan.bookTitle}`.slice(0, 200), tax_category: 'standard' },
    } }],
  });
  await db.doc(`payments/${transaction.id}`).set({
    loanId, payerId: user.uid, participants: loan.participants, provider: 'paddle', amount: loan.total, currency: 'pkr',
    chargedCents, depositCents: lines.find((l) => l.key === 'deposit')?.cents ?? 0, chargedCurrency: 'usd',
    status: 'pending', refundAmount: 0, createdAt: FieldValue.serverTimestamp(),
  });
  await loanRef.update({ checkoutId: transaction.id });
  return { url: payUrl(transaction.id) };
}

/** Asks Paddle whether the payment is complete. Used by the app and by the webhook; safe to call twice. */
export async function verifyCheckout(id) {
  let transaction = await paddle('GET', `/transactions/${id}`);
  // "paid" becomes "completed" a moment later, and only then can it be refunded.
  for (let i = 0; i < 5 && transaction.status === 'paid'; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    transaction = await paddle('GET', `/transactions/${id}`);
  }
  if (transaction.status !== 'completed') return { paid: false };
  const { total, currency_code: currency } = transaction.details.totals;
  const items = transaction.details.line_items;
  const paymentRef = db.doc(`payments/${id}`);
  const needsRefund = await db.runTransaction(async (tx) => {
    const payment = (await tx.get(paymentRef)).data();
    if (!payment) throw notFound();
    if (payment.status !== 'pending') return false;
    if (Number(total) !== payment.chargedCents || currency !== 'USD') throw conflict('The paid amount does not match this loan.');
    const loanRef = db.doc(`loans/${payment.loanId}`);
    const loan = (await tx.get(loanRef)).data();
    // Paddle needs the item's id to refund part of it.
    const paid = { itemId: items[0].id, paidAt: FieldValue.serverTimestamp() };
    // The loan was cancelled, or already paid another way, while this payment was open.
    if (loan.status !== 'approved' || loan.paymentStatus !== 'unpaid') {
      tx.update(paymentRef, { ...paid, status: 'refund_pending', refundAmount: payment.amount });
      return true;
    }
    tx.update(paymentRef, { ...paid, status: 'paid' });
    tx.update(loanRef, { paymentStatus: 'paid', paymentId: id });
    notify(loan.ownerId, { type: 'payment', title: 'Payment received', body: `${loan.borrowerName} paid for "${loan.bookTitle}".`, link: `/loan/${payment.loanId}` }, tx);
    return false;
  });
  if (needsRefund) await sendRefund(id).catch((err) => console.error('Refund waiting for a retry:', err.message));
  return { paid: true };
}

/** Sends a refund that is already recorded as "refund_pending". A failed one stays pending and an admin can retry it. */
export async function sendRefund(paymentId) {
  const ref = db.doc(`payments/${paymentId}`);
  // Only one request at a time may send the refund.
  const payment = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw notFound();
    if (data.status !== 'refund_pending') throw conflict('This payment has no refund waiting.');
    if (data.refundStartedAt > Date.now() - 120_000) throw conflict('This refund is already being sent.');
    tx.update(ref, { refundStartedAt: Date.now() });
    return data;
  });
  try {
    // An earlier attempt may have reached Paddle although we never saw the answer.
    const earlier = await paddle('GET', `/adjustments?transaction_id=${paymentId}&action=refund`);
    if (!earlier.some((a) => a.status !== 'rejected')) {
      const full = payment.refundAmount === payment.amount;
      await paddle('POST', '/adjustments', {
        action: 'refund', transaction_id: paymentId, reason: full ? 'Loan cancelled' : 'Book returned',
        ...(full ? { type: 'full' } : { type: 'partial', items: [{ item_id: payment.itemId, type: 'partial', amount: String(payment.depositCents) }] }),
      });
    }
    await ref.update({ status: 'refunded', refundStartedAt: 0, refundedAt: FieldValue.serverTimestamp() });
  } catch (err) {
    await ref.update({ refundStartedAt: 0 });
    throw err;
  }
}

export async function handleWebhook(rawBody, signature) {
  if (!env.paddle.webhookSecret) throw notConfigured('Paddle webhook');
  if (!validSignature(rawBody, signature)) throw new ApiError(400, 'Invalid signature.');
  const { event_type: type, data } = JSON.parse(rawBody);
  const id = type === 'adjustment.updated' ? data.transaction_id : data?.id;
  if (!['transaction.completed', 'adjustment.updated'].includes(type)) return;
  const payment = (await db.doc(`payments/${id}`).get()).data();
  if (!payment) return; // not one of our payments
  if (type === 'transaction.completed') await verifyCheckout(id);
  // A refused refund goes back on the admin's list.
  else if (data.action === 'refund' && data.status === 'rejected' && payment.status === 'refunded') await db.doc(`payments/${id}`).update({ status: 'refund_pending' });
}
