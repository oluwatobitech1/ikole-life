// Browser Firebase client. Never import firebase-admin or @ikole/server here (lint enforces it).
import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";

const emulators = process.env.NEXT_PUBLIC_USE_EMULATORS === "true";
const config = emulators
  ? { apiKey: "demo-key", authDomain: "demo-ikole-life.firebaseapp.com", projectId: "demo-ikole-life", appId: "demo-app", storageBucket: "demo-ikole-life.firebasestorage.app" }
  : {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    };

/** Off until the owner has set up and tested the Google provider. */
export const googleEnabled = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN === "true";

// Storage needs billing on a real project, so a missing bucket must not switch accounts off.
export const isConfigured = [config.apiKey, config.authDomain, config.projectId, config.appId].every(Boolean);

type Services = { app: FirebaseApp; auth: Auth; db: Firestore; functions: Functions };
let services: Services | undefined;
let storageService: FirebaseStorage | undefined;

export function firebase(): Services {
  if (services) return services;
  if (!isConfigured) throw new Error("not-configured");
  const app = getApps()[0] ?? initializeApp(config);

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_KEY;
  if (siteKey && !emulators && typeof window !== "undefined") {
    const debugToken = process.env.NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN;
    // Local development only: a debug token in a production build would defeat App Check.
    if (debugToken && process.env.NODE_ENV !== "production") Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: debugToken });
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
  }

  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app, process.env.NEXT_PUBLIC_FUNCTIONS_REGION || "europe-west1");
  if (emulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  }
  return (services = { app, auth, db, functions });
}

/** Loaded separately so pages that never upload do not need a bucket. */
export function storage(): FirebaseStorage {
  if (storageService) return storageService;
  const { app } = firebase();
  if (!config.storageBucket) throw new Error("not-configured");
  storageService = getStorage(app);
  if (emulators) connectStorageEmulator(storageService, "127.0.0.1", 9199);
  return storageService;
}
