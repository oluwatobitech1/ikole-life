// SERVER ONLY. Used by Cloud Functions, scripts and (later) the game server.
// Credentials come from the environment (Application Default Credentials), never from a file in this repo.
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

if (typeof window !== "undefined") throw new Error("The Admin module must never run in a browser.");

export function admin(projectId?: string) {
  const app = getApps()[0] ?? initializeApp(projectId ? { projectId } : undefined);
  return { auth: getAuth(app), db: getFirestore(app) };
}
