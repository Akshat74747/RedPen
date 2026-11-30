// Firebase init: App, App Check, Anonymous Auth.
// Config comes from VITE_FIREBASE_* env vars (app/.env.local, never committed).
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, signInAnonymously, type Auth, type User } from 'firebase/auth';

/** VITE_USE_EMULATORS=true points Auth and Firestore at the local emulators (dev and tests). */
export const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let appCheck: AppCheck | null = null;
let auth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!firebaseConfigured) {
    throw new Error('Firebase is not configured. Copy app/.env.example to app/.env.local and fill it in.');
  }
  if (app) return app;
  app = initializeApp(config);

  // Debug token for localhost only. Never set on the hosted build.
  if (env.DEV) {
    const debugToken = env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined;
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken || true;
  }
  const siteKey = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY as string | undefined;
  if (siteKey) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } else {
    console.warn('[RedPen] VITE_RECAPTCHA_ENTERPRISE_SITE_KEY missing: App Check not initialized. AI Logic calls will be rejected if App Check is enforced.');
  }
  auth = getAuth(app);
  if (useEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return app;
}

export function getAppCheckInstance(): AppCheck | null {
  getFirebaseApp();
  return appCheck;
}

let signInPromise: Promise<User> | null = null;

export function ensureSignedIn(): Promise<User> {
  getFirebaseApp();
  if (!signInPromise) {
    signInPromise = signInAnonymously(auth!).then((cred) => cred.user).catch((e) => {
      signInPromise = null;
      throw e;
    });
  }
  return signInPromise;
}
