"use client";
import { useEffect, useState } from "react";
import { sendVerification } from "@/lib/auth-actions";
import { errorMessage } from "@/lib/errors";
import { useAuth } from "./auth-provider";
import { Button, StatusMessage, type Status } from "./ui";

export function VerifyEmail({ email }: { email: string | null }) {
  const { user, refresh, signOut } = useAuth();
  // Set by the sign-up form when the first email could not be sent.
  const [status, setStatus] = useState<Status>(() => {
    try {
      return sessionStorage.getItem("ikole:unsent") ? { kind: "error", message: "We couldn't send the email. Use Send again." } : null;
    } catch { return null; }
  });
  const [busy, setBusy] = useState<"check" | "send" | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check() {
    setBusy("check");
    setStatus(null);
    const result = await refresh().catch(() => "offline" as const);
    if (result === "offline") setStatus({ kind: "error", message: errorMessage({ code: "auth/network-request-failed" }) });
    else if (result === "unverified") setStatus({ kind: "error", message: "We can't see the verification yet. Open the link in the email, then try again." });
    setBusy(null);
  }
  async function resend() {
    if (!user) return;
    setBusy("send");
    setStatus(null);
    try {
      await sendVerification(user);
      try { sessionStorage.removeItem("ikole:unsent"); } catch { /* nothing to clear */ }
      setStatus({ kind: "success", message: "Email sent. Check your inbox and spam folder." });
      setWait(60);
    } catch (e) {
      setStatus({ kind: "error", message: errorMessage(e) });
    }
    setBusy(null);
  }
  return (
    <div className="space-y-4">
      <p className="wrap-break-word">Open the link we sent to <strong>{email}</strong>. If nothing has arrived, send it again.</p>
      <StatusMessage status={status} />
      <div className="flex flex-wrap gap-3">
        <Button onClick={check} loading={busy === "check"}>I have verified my email</Button>
        <Button variant="secondary" onClick={resend} loading={busy === "send"} disabled={wait > 0}>{wait ? `Send again in ${wait}s` : "Send again"}</Button>
      </div>
      <p><button type="button" className="underline" onClick={() => signOut().catch((e) => setStatus({ kind: "error", message: errorMessage(e) }))}>Wrong address? Sign out</button></p>
    </div>
  );
}
