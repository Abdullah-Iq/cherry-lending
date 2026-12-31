import { reauthenticateWithCredential, signInWithCredential, type User } from 'firebase/auth';
import { auth } from '@/config/firebase';
import { googleCredential } from './google-credential';

export async function signInWithGoogle() {
  const credential = await googleCredential();
  if (credential) await signInWithCredential(auth, credential);
}
export async function confirmWithGoogle(user: User) {
  const credential = await googleCredential();
  if (!credential) throw new Error('Google sign-in was closed.');
  await reauthenticateWithCredential(user, credential);
}
