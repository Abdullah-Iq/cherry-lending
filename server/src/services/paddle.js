import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { notConfigured } from '../middleware/errors.js';

let send = async (method, path, body) => {
  const res = await fetch(`https://sandbox-api.paddle.com${path}`, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${env.paddle.apiKey}`, 'Content-Type': 'application/json' },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Paddle ${res.status} ${json.error?.code ?? ''}: ${json.error?.detail ?? 'no details'}`);
  return json.data;
};
/** Tests replace Paddle with a fake. */
export const usePaddle = (fake) => { send = fake; Object.assign(env.paddle, { apiKey: 'fake', clientToken: 'test_fake', webhookSecret: 'fake' }); };

export async function paddle(method, path, body) {
  if (!env.paddle.apiKey || !env.paddle.clientToken) throw notConfigured('Payment (Paddle sandbox)');
  return send(method, path, body);
}

/** Header format: "ts=1700000000;h1=<HMAC-SHA256 of 'ts:body'>". Events older than five minutes are refused. */
export function validSignature(rawBody, header, now = Date.now()) {
  const parts = (header ?? '').split(';').map((p) => p.split('='));
  const ts = parts.find(([k]) => k === 'ts')?.[1];
  if (!ts || !(Math.abs(now / 1000 - Number(ts)) <= 300)) return false;
  const expected = createHmac('sha256', env.paddle.webhookSecret).update(`${ts}:`).update(rawBody).digest();
  return parts.some(([k, v]) => {
    const given = k === 'h1' ? Buffer.from(v ?? '', 'hex') : Buffer.alloc(0);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
