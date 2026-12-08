"use client";
import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { checkSession, expectedSession, logOut, rememberSession, tokenVerified } from "@/lib/auth-actions";
import { errorMessage } from "@/lib/errors";
import { firebase, isConfigured } from "@/lib/firebase";

type Snapshot = { user: User | null; verified: boolean; loading: boolean };
type AuthState = Snapshot & {
  /** Why the last session was ended by the server, if it was. */
  notice: string | null;
  refresh: () => Promise<"verified" | "unverified" | "offline">;
  signOut: () => Promise<void>;
};
const AuthContext = createContext<AuthState>({ user: null, verified: false, loading: true, notice: null, refresh: async () => "unverified", signOut: async () => {} });
export const useAuth = () => useContext(AuthContext);

// Sessions persist in the browser (the Firebase web default) until sign-out or the server ends them.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Snapshot>({ user: null, verified: false, loading: isConfigured });
  const [notice, setNotice] = useState<string | null>(null);

  // "verified" means the token says so too, so screens never run ahead of Security Rules.
  const publish = useCallback(async () => {
    const user = firebase().auth.currentUser;
    const verified = user ? await tokenVerified(user) : false;
    // Ignore the result if someone else signed in or out while we waited.
    if (firebase().auth.currentUser === user) setState({ user, verified, loading: false });
    return verified;
  }, []);

  const refresh = useCallback(async () => {
    const user = firebase().auth.currentUser;
    if (!user) return "unverified" as const;
    const check = await checkSession(user);
    if (check.ended !== null) {
      setNotice(errorMessage({ code: check.ended === "auth/user-not-found" ? "auth/user-token-expired" : check.ended }));
      return "unverified" as const;
    }
    // reload() changes the user object in place, so copy what screens depend on.
    if (await publish()) return "verified" as const;
    return check.reached ? ("unverified" as const) : ("offline" as const);
  }, [publish]);

  useEffect(() => {
    if (!isConfigured) return;
    let checked: string | undefined;
    const stop = onAuthStateChanged(firebase().auth, (user) => {
      if (user) { setNotice(null); rememberSession(true); }
      // On page load Firebase silently drops a disabled or deleted account.
      else if (expectedSession()) {
        rememberSession(false);
        setNotice(errorMessage({ code: "auth/user-token-expired" }));
      }
      void publish();
      // A restored session may belong to an account that has since been disabled or deleted.
      if (user && checked !== user.uid) { checked = user.uid; void refresh(); }
    });
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => { stop(); document.removeEventListener("visibilitychange", onFocus); };
  }, [publish, refresh]);

  return <AuthContext.Provider value={{ ...state, notice, refresh, signOut: logOut }}>{children}</AuthContext.Provider>;
}
