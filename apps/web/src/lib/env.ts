/// <reference types="vite/client" />

export const webEnv = {
  appUrl: (import.meta.env.APP_URL ?? '').replace(/\/+$/, ''),
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, ''),
  firebase: {
    apiKey: import.meta.env.FIREBASE_API_KEY ?? import.meta.env.VITE_FIREBASE_API_KEY ?? '',
    authDomain:
      import.meta.env.FIREBASE_AUTH_DOMAIN ?? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId:
      import.meta.env.FIREBASE_PROJECT_ID ?? import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
    storageBucket:
      import.meta.env.FIREBASE_STORAGE_BUCKET ??
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ??
      '',
    messagingSenderId:
      import.meta.env.FIREBASE_MESSAGING_SENDER_ID ??
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ??
      '',
    appId: import.meta.env.FIREBASE_APP_ID ?? import.meta.env.VITE_FIREBASE_APP_ID ?? '',
  },
};

export function isFirebaseWebConfigured(): boolean {
  return Boolean(
    webEnv.firebase.apiKey && webEnv.firebase.authDomain && webEnv.firebase.projectId,
  );
}
