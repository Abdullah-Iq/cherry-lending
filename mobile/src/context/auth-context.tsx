import {
  createUserWithEmailAndPassword, EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updatePassword, updateProfile, type User,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth, db } from '@/config/firebase';
import { api } from '@/lib/api';
import { confirmWithGoogle, signInWithGoogle } from '@/lib/google-auth';
import type { UserDoc } from '@/lib/types';

export type Registration = { displayName: string; email: string; password: string; phone: string; city: string };
type AuthValue = {
  loading: boolean; user: User | null; uid: string; verified: boolean; profile: UserDoc | null; isStaff: boolean; isAdmin: boolean; hasPassword: boolean;
  register: (form: Registration) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  google: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  checkVerification: () => Promise<boolean>;
  changePassword: (current: string, next: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  logOut: () => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);

/** Writes the profile AFTER the account exists, under the account's UID. The password is never stored. */
async function createProfile(user: User, details: { displayName: string; phone: string; city: string }) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', user.uid), { ...details, email: user.email, photoURL: null, role: 'member', status: 'active', createdAt: serverTimestamp() });
  batch.set(doc(db, 'publicProfiles', user.uid), { displayName: details.displayName, photoURL: null, city: details.city, bio: '', availability: {}, ratingAvg: 0, ratingCount: 0 });
  await batch.commit();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [verified, setVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<{ uid: string; data: UserDoc | null } | null>(null);
  const registering = useRef(false);

  useEffect(() => onAuthStateChanged(auth, (next) => {
    setUser(next); setVerified(next?.emailVerified ?? false); setAuthReady(true);
  }), []);

  const uid = user?.uid ?? '';
  useEffect(() => {
    if (!user) return;
    // Live, so a new role or a suspension takes effect at once.
    return onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.exists()) { setProfile({ uid: user.uid, data: snap.data() as UserDoc }); return; }
      // First Google sign-in, or a registration that was interrupted.
      if (!registering.current && !snap.metadata.fromCache) {
        createProfile(user, { displayName: (user.displayName ?? 'New reader').slice(0, 60), phone: '', city: '' })
          .catch(() => setProfile({ uid: user.uid, data: null }));
      }
    }, () => setProfile({ uid: user.uid, data: null }));
  }, [user]);

  const current = profile?.uid === uid ? profile.data : null;
  const loading = !authReady || (user !== null && profile?.uid !== uid);

  const value = useMemo<AuthValue>(() => {
    const signedIn = () => { if (!auth.currentUser) throw new Error('Please sign in again.'); return auth.currentUser; };
    const usesPassword = user?.providerData.some((p) => p.providerId === 'password') ?? false;
    const confirmIdentity = async (password: string) => {
      const me = signedIn();
      if (usesPassword) await reauthenticateWithCredential(me, EmailAuthProvider.credential(me.email ?? '', password));
      else await confirmWithGoogle(me);
      return me;
    };
    return {
      loading, user, uid, verified, profile: current, hasPassword: usesPassword,
      isStaff: current?.role === 'librarian' || current?.role === 'admin', isAdmin: current?.role === 'admin',
      register: async ({ password, email, displayName, phone, city }) => {
        registering.current = true;
        try {
          const { user: created } = await createUserWithEmailAndPassword(auth, email, password);
          await createProfile(created, { displayName, phone, city });
          await updateProfile(created, { displayName });
          await sendEmailVerification(created);
        } finally { registering.current = false; }
      },
      signIn: async (email, password) => { await signInWithEmailAndPassword(auth, email, password); },
      google: signInWithGoogle,
      resetPassword: (email) => sendPasswordResetEmail(auth, email),
      resendVerification: () => sendEmailVerification(signedIn()),
      checkVerification: async () => {
        const me = signedIn();
        await me.reload();
        if (me.emailVerified) { await me.getIdToken(true); setVerified(true); } // the new token carries email_verified
        return me.emailVerified;
      },
      changePassword: async (now, next) => { await updatePassword(await confirmIdentity(now), next); },
      deleteAccount: async (password) => {
        const me = await confirmIdentity(password);
        await me.getIdToken(true);
        await api.delete('/me');
        await signOut(auth);
      },
      logOut: () => signOut(auth),
    };
  }, [loading, user, uid, verified, current]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
