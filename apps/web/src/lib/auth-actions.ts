// Every Firebase Authentication call the app makes. Tested against the emulator in test/auth.emu.ts.
import {
  createUserWithEmailAndPassword, deleteUser, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User,
} from "firebase/auth";
import { errorCode } from "./errors";
import { firebase } from "./firebase";

const SESSION_ENDED = ["auth/user-disabled", "auth/user-not-found", "auth/user-token-expired", "auth/invalid-user-token"];

// Remembers that this browser was signed in, so an ending we did not ask for can be explained.
const MARK = "ikole:signed-in";
export function rememberSession(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(MARK, "1");
    else localStorage.removeItem(MARK);
  } catch { /* storage unavailable: no explanation, nothing else changes */ }
}
export function expectedSession(): boolean {
  try { return localStorage.getItem(MARK) === "1"; } catch { return false; }
}

/** The verification link returns here. Falls back to Firebase's own page if the domain is not authorised. */
export async function sendVerification(user: User): Promise<void> {
  const origin = typeof location === "undefined" ? undefined : location.origin;
  try {
    await sendEmailVerification(user, origin ? { url: `${origin}/verify-email` } : undefined);
  } catch (e) {
    if (errorCode(e) !== "auth/unauthorized-continue-uri") throw e;
    await sendEmailVerification(user);
  }
}

export async function register(email: string, password: string): Promise<{ user: User; emailSent: boolean }> {
  const { user } = await createUserWithEmailAndPassword(firebase().auth, email, password);
  // The account exists now, so a failed email is not a failed registration: it can be resent.
  const emailSent = await sendVerification(user).then(() => true, () => false);
  return { user, emailSent };
}

export const logIn = (email: string, password: string) => signInWithEmailAndPassword(firebase().auth, email, password);
export async function logOut(): Promise<void> {
  rememberSession(false);
  await signOut(firebase().auth);
}
export async function removeAccount(user: User): Promise<void> {
  rememberSession(false);
  await deleteUser(user).catch((e) => {
    // Only if still signed in: a failure may itself have ended the session.
    if (firebase().auth.currentUser) rememberSession(true);
    throw e;
  });
}

/** Resolves the same way for known and unknown addresses, so it cannot be used to find accounts. */
export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(firebase().auth, email);
  } catch (e) {
    if (errorCode(e) !== "auth/user-not-found") throw e;
  }
}

/**
 * True only when the ID token (which Security Rules read) says the email is verified.
 * Gets a new token if the account is verified but the token is older than that.
 */
export async function tokenVerified(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  const claim = async () => (await user.getIdTokenResult()).claims.email_verified === true;
  try {
    if (await claim()) return true;
    await user.getIdToken(true);
    return await claim();
  } catch {
    return false;
  }
}

export type SessionCheck = { ended: string } | { ended: null; reached: boolean };

/**
 * Ask the server about the signed-in account. Picks up email verification, and ends the session
 * if the account was disabled or deleted. Network problems leave the session alone.
 */
export async function checkSession(user: User): Promise<SessionCheck> {
  try {
    await user.reload();
    return { ended: null, reached: true };
  } catch (e) {
    const code = errorCode(e);
    if (!SESSION_ENDED.includes(code)) return { ended: null, reached: false };
    await logOut();
    return { ended: code };
  }
}
