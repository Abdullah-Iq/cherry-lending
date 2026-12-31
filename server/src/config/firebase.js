import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

function start() {
  if (getApps().length) return getApps()[0];
  // The emulators (used by tests) need only a project ID.
  if (process.env.FIRESTORE_EMULATOR_HOST) return initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-cherry' });
  if (!env.serviceAccount) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing. See .env.example.');
  return initializeApp({ credential: cert(JSON.parse(env.serviceAccount)) });
}

const app = start();
export const auth = getAuth(app);
export const db = getFirestore(app);
