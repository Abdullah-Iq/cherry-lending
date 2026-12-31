import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
// @ts-expect-error This export exists only in Firebase's React Native build.
import { getAuth, getReactNativePersistence, initializeAuth, type Auth } from 'firebase/auth';

/** On a phone the session is kept in AsyncStorage, so people stay signed in. */
export const createAuth = (app: FirebaseApp, firstLoad: boolean): Auth =>
  firstLoad ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }) : getAuth(app);
