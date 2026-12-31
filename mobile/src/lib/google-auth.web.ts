import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, type User } from 'firebase/auth';
import { auth } from '@/config/firebase';

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, provider);
}
export async function confirmWithGoogle(user: User) { await reauthenticateWithPopup(user, new GoogleAuthProvider()); }
