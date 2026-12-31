import type { Timestamp } from 'firebase/firestore';

export const money = (amount: number) => (amount === 0 ? 'Free' : `Rs ${amount.toLocaleString('en-US')}`);
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const day = (t: Timestamp | null | undefined) => t?.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';
export const time = (t: Timestamp | null | undefined) => t?.toDate().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) ?? '';
export function ago(t: Timestamp | null | undefined) {
  if (!t) return 'now';
  const minutes = Math.floor((Date.now() - t.toMillis()) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return day(t);
}
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'The email or password is not correct.',
  'auth/wrong-password': 'The password is not correct.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
  'auth/weak-password': 'Please choose a stronger password.',
  'auth/invalid-email': 'This email address is not valid.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
  'auth/network-request-failed': 'No internet connection.',
  'auth/user-disabled': 'This account has been suspended.',
  'auth/popup-closed-by-user': 'Google sign-in was closed.',
  'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups and try again.',
  'permission-denied': 'You are not allowed to do this.',
  unavailable: 'No internet connection.',
};
export function errorText(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code && FIREBASE_MESSAGES[code]) return FIREBASE_MESSAGES[code];
  return error instanceof Error && !code ? error.message : 'Something went wrong. Please try again.';
}
