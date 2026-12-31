import { randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { db } from '../config/firebase.js';
import { notConfigured, notFound } from '../middleware/errors.js';

/** The page that opens Paddle's checkout, for both the website and the phone app. */
export async function payPage(req, res) {
  if (!env.paddle.clientToken) throw notConfigured('Payment (Paddle sandbox)');
  const id = String(req.query._ptxn ?? '');
  const payment = /^txn_[a-z0-9]+$/.test(id) ? (await db.doc(`payments/${id}`).get()).data() : null;
  if (!payment) throw notFound('This payment does not exist.');
  const nonce = randomBytes(16).toString('base64');
  const back = `${env.appUrl}/loan/${payment.loanId}`;
  // Values go into the script as JSON, with "<" escaped so they can never end it.
  const js = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  res.set({
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' https://cdn.paddle.com https://public.profitwell.com; style-src 'unsafe-inline' https://*.paddle.com; img-src data: https://*.paddle.com; font-src https://*.paddle.com; connect-src https://*.paddle.com https://*.profitwell.com; frame-src https://*.paddle.com; base-uri 'none'; frame-ancestors 'none'`,
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store',
  });
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pay | Cherry</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:48px 20px;text-align:center;color:#2b1a1d;background:#fff8f8}main{max-width:420px;margin:auto}button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:12px 20px;background:#b41f3a;color:#fff;cursor:pointer}a{color:#b41f3a}</style></head>
<body><main><h1>Cherry test payment</h1>
<p>No real money is taken. The sandbox charges US dollars: <b>Rs ${payment.amount.toLocaleString('en-US')}</b> is <b>$${(payment.chargedCents / 100).toFixed(2)}</b> at a fixed test rate.</p>
<p id="status" role="status">Opening the payment window…</p><p><button id="open" type="button">Open payment window</button></p><p><a href="${back}">Back to the loan</a></p></main>
<script nonce="${nonce}" src="https://cdn.paddle.com/paddle/v2/paddle.js"></script>
<script nonce="${nonce}">
const status = document.getElementById('status');
if (!window.Paddle) status.textContent = 'The payment window could not load. Check your connection and reload.';
else {
  const open = () => Paddle.Checkout.open({ transactionId: ${js(id)} });
  Paddle.Environment.set('sandbox');
  // Paddle opens the window by itself when the address contains _ptxn, so the settings belong here.
  Paddle.Initialize({ token: ${js(env.paddle.clientToken)}, checkout: { settings: { displayMode: 'overlay', showAddDiscounts: false, showAddTaxId: false } }, eventCallback: (e) => {
    if (e.name === 'checkout.loaded') status.textContent = '';
    if (e.name === 'checkout.error') status.textContent = 'Paddle could not open this payment.';
    // Only a hint for the screen: the server asks Paddle itself before it marks a loan as paid.
    if (e.name === 'checkout.completed') { status.textContent = 'Payment sent. Returning to Cherry…'; setTimeout(() => location.assign(${js(`${back}?paid=1`)}), 1500); }
  } });
  document.getElementById('open').addEventListener('click', open);
}
</script></body></html>`);
}
