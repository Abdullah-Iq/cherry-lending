import type { FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

export const createAuth = (app: FirebaseApp, _firstLoad: boolean) => getAuth(app);
