"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { accessState, type AccessState, type StoredProfile } from "@ikole/shared";
import { loadProfile } from "@/lib/data";
import { errorMessage } from "@/lib/errors";
import { useAuth } from "./auth-provider";
import { Button, Page, StatusMessage } from "./ui";

type Loaded = { uid: string; profile: StoredProfile | null } | { uid: string; error: string };
export type GateContext = { uid: string; email: string | null; profile: StoredProfile | null; setProfile: (p: StoredProfile) => void };

const home: Record<Exclude<AccessState, "signed-out">, string> = { unverified: "/verify-email", onboarding: "/onboarding", ready: "/dashboard" };

/**
 * Shows a page only to visitors in the state it needs, and sends everyone else where they belong.
 * It controls what is shown; the data itself is protected by Security Rules.
 */
export function Gate({ need, children }: { need: Exclude<AccessState, "signed-out">; children: (ctx: GateContext) => ReactNode }) {
  const { user, verified, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const uid = user?.uid;

  const load = useCallback((id: string) => {
    loadProfile(id).then(
      (profile) => setLoaded({ uid: id, profile }),
      (e) => setLoaded({ uid: id, error: errorMessage(e) }),
    );
  }, []);
  // Unverified accounts are decided without touching the database.
  useEffect(() => { if (uid && verified) load(uid); }, [uid, verified, load]);

  const records = loaded && loaded.uid === uid ? loaded : null;
  const profile = records && "profile" in records ? records.profile : null;
  const known = !loading && (!user || !verified || (records !== null && "profile" in records));
  const state = known ? accessState(user && { emailVerified: verified }, profile !== null) : null;

  useEffect(() => {
    if (!state || state === need) return;
    router.replace(state === "signed-out" ? `/sign-in?next=${encodeURIComponent(pathname)}` : home[state]);
  }, [state, need, pathname, router]);

  const wait = (text: string) => <Page title="One moment" narrow><p role="status">{text}</p></Page>;
  if (loading) return wait("Checking your sign-in…");
  if (user && records && "error" in records) {
    return (
      <Page title="We couldn't load your profile" narrow>
        <StatusMessage status={{ kind: "error", message: records.error }} />
        <div className="mt-4"><Button onClick={() => { setLoaded(null); load(user.uid); }}>Try again</Button></div>
      </Page>
    );
  }
  if (!state) return wait("Loading your profile…");
  if (state !== need || !user) return wait("Taking you to the right page…");
  return <>{children({ uid: user.uid, email: user.email, profile, setProfile: (p) => setLoaded({ uid: user.uid, profile: p }) })}</>;
}
