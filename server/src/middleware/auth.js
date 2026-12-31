import { auth, db } from '../config/firebase.js';
import { ApiError, forbidden } from './errors.js';

/** Verifies the Firebase ID token and loads the caller's role from Firestore. */
export async function requireUser(req, _res, next) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (!token) throw new ApiError(401, 'Please sign in first.');
  let decoded;
  try { decoded = await auth.verifyIdToken(token, true); }
  catch { throw new ApiError(401, 'Your session has expired. Please sign in again.'); }
  const profile = await db.doc(`users/${decoded.uid}`).get();
  if (!profile.exists) throw forbidden('Your profile is not complete.');
  if (profile.data().status !== 'active') throw forbidden('Your account is suspended.');
  req.user = { uid: decoded.uid, verified: decoded.email_verified === true, authTime: decoded.auth_time, ...profile.data() };
  next();
}

export function requireVerified(req, _res, next) {
  if (!req.user.verified) throw forbidden('Please verify your email address first.');
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};
