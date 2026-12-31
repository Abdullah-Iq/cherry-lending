// Pure rules of the lending workflow: no database here, so it is easy to test.
//
//  requested -> approved -> active -> returned
//      |            |
//      +-> declined +-> cancelled      (requested can also be cancelled)

const TRANSITIONS = {
  approve: { from: ['requested'], to: 'approved', by: ['owner'] },
  decline: { from: ['requested'], to: 'declined', by: ['owner'] },
  cancel: { from: ['requested', 'approved'], to: 'cancelled', by: ['owner', 'borrower'] },
  handover: { from: ['approved'], to: 'active', by: ['owner'] },
  return: { from: ['active'], to: 'returned', by: ['owner'] },
};
export const ACTIONS = Object.keys(TRANSITIONS);

export function nextStatus(loan, action, uid) {
  const rule = TRANSITIONS[action];
  if (!rule) return { error: 'Unknown action.', status: 400 };
  const role = uid === loan.ownerId ? 'owner' : uid === loan.borrowerId ? 'borrower' : null;
  if (!role || !rule.by.includes(role)) return { error: 'You are not allowed to do this.', status: 403 };
  if (!rule.from.includes(loan.status)) return { error: `A loan that is ${loan.status} cannot be changed this way.`, status: 409 };
  if (action === 'handover' && loan.total > 0 && loan.paymentStatus !== 'paid') {
    return { error: 'The borrower has not paid yet.', status: 409 };
  }
  return { to: rule.to };
}

/** Lending fee is charged per started week; the deposit is refundable. */
export function priceLoan({ feePerWeek, deposit }, days) {
  const fee = feePerWeek * Math.ceil(days / 7);
  return { fee, deposit, total: fee + deposit };
}

/** How much goes back to the borrower. Late or not, the deposit is returned once the book is back. */
export function refundFor(loan, action) {
  if (loan.paymentStatus !== 'paid') return 0;
  if (action === 'cancel') return loan.total;
  if (action === 'return') return loan.deposit;
  return 0;
}
