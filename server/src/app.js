import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { api } from './routes/index.js';
import { payPage } from './routes/pay.js';
import { handleWebhook } from './services/payments.js';

export const app = express();
app.set('trust proxy', 1); // Render puts one proxy in front of the app
app.use(helmet());
// The phone app sends no Origin header; browsers must come from our own site.
app.use(cors({ origin: env.allowedOrigins }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/pay', rateLimit({ windowMs: 60_000, limit: 60 }), payPage);

// Paddle signs the exact bytes it sent, so this route needs the raw body.
app.post('/webhooks/paddle', express.raw({ type: 'application/json' }), async (req, res) => {
  await handleWebhook(req.body, req.headers['paddle-signature']);
  res.json({ received: true });
});

app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please wait a minute.' } }), api);
app.use((_req, _res) => { throw notFound('This address does not exist.'); });
app.use(errorHandler);
