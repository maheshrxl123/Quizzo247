import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { isFirebaseWebConfigured, webEnv } from './env';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;

if (isFirebaseWebConfigured()) {
  appInstance = initializeApp(webEnv.firebase);
  authInstance = getAuth(appInstance);
}

export function getClientAuth(): Auth | null {
  return authInstance;
}
