"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { resetSchema, safeNextPath, signInSchema, signUpSchema, validate, type FieldErrors } from "@ikole/shared";
import { logIn, register, requestPasswordReset } from "@/lib/auth-actions";
import { errorMessage } from "@/lib/errors";
import { firebase, googleEnabled } from "@/lib/firebase";
import { useAuth } from "./auth-provider";
import { Button, Checkbox, Field, StatusMessage, type Status } from "./ui";

function useForm() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  return { errors, setErrors, status, setStatus, busy, setBusy };
}

/** Move focus to the first invalid field so keyboard and screen reader users find it. */
function focusFirstError(form: HTMLFormElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
}

/** Send already signed-in visitors on, unless a form on this page is still working. */
function useRedirectWhenSignedIn(paused: React.RefObject<boolean>) {
  const { user } = useAuth();
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  useEffect(() => { if (user && !paused.current) router.replace(next); }, [user, next, router, paused]);
  return () => router.replace(next);
}

function GoogleButton({ disabled, onStart, onError, onDone }: { disabled: boolean; onStart: () => void; onError: (m: string) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button type="button" variant="secondary" loading={busy} disabled={disabled} onClick={async () => {
      setBusy(true);
      onStart();
      try {
        await signInWithPopup(firebase().auth, new GoogleAuthProvider());
        onDone();
      } catch (e) {
        onError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }}>Continue with Google</Button>
  );
}

export function SignInForm() {
  const f = useForm();
  const { notice } = useAuth();
  const working = useRef(false);
  const go = useRedirectWhenSignedIn(working);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const result = validate(signInSchema, Object.fromEntries(new FormData(form)));
    f.setErrors(result.errors ?? {});
    f.setStatus(null);
    if (result.errors) return focusFirstError(form);
    f.setBusy(true);
    working.current = true;
    try {
      await logIn(result.data.email, result.data.password);
      f.setStatus({ kind: "success", message: "Signed in. Opening your page…" });
      go();
    } catch (err) {
      working.current = false;
      f.setStatus({ kind: "error", message: errorMessage(err) });
      f.setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={f.errors.password} />
        <StatusMessage status={f.status ?? (notice ? { kind: "error", message: notice } : null)} />
        <Button type="submit" loading={f.busy}>Sign in</Button>
      </form>
      {googleEnabled && <GoogleButton disabled={f.busy} onStart={() => f.setStatus(null)} onError={(message) => f.setStatus({ kind: "error", message })} onDone={go} />}
      <p><Link href="/forgot-password" className="underline">Forgot your password?</Link></p>
      <p>New here? <Link href="/sign-up" className="underline">Create an account</Link></p>
    </div>
  );
}

export function SignUpForm() {
  const f = useForm();
  const working = useRef(false);
  const go = useRedirectWhenSignedIn(working);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const result = validate(signUpSchema, { ...Object.fromEntries(data), confirmAdult: data.get("confirmAdult") === "on" });
    f.setErrors(result.errors ?? {});
    f.setStatus(null);
    if (result.errors) return focusFirstError(form);
    f.setBusy(true);
    working.current = true;
    try {
      const { emailSent } = await register(result.data.email, result.data.password);
      try {
        if (emailSent) sessionStorage.removeItem("ikole:unsent");
        else sessionStorage.setItem("ikole:unsent", "1");
      } catch { /* storage unavailable: "Send again" is still offered */ }
      // The verify-email page offers to resend if the message did not go out.
      f.setStatus({ kind: "success", message: "Account created. Next, verify your email…" });
      go();
    } catch (err) {
      working.current = false;
      f.setStatus({ kind: "error", message: errorMessage(err) });
      f.setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" error={f.errors.password} hint="At least 8 characters." />
        <Checkbox name="confirmAdult" error={f.errors.confirmAdult}>I am 18 or older.</Checkbox>
        <p className="text-sm text-muted">After this you will verify your email, then set up your profile. See the draft <Link href="/privacy" className="underline">privacy notice</Link>.</p>
        <StatusMessage status={f.status} />
        <Button type="submit" loading={f.busy}>Create account</Button>
      </form>
      {googleEnabled && <GoogleButton disabled={f.busy} onStart={() => f.setStatus(null)} onError={(message) => f.setStatus({ kind: "error", message })} onDone={go} />}
      <p>Already have an account? <Link href="/sign-in" className="underline">Sign in</Link></p>
    </div>
  );
}

export function ResetForm() {
  const f = useForm();
  const sent: Status = { kind: "success", message: "If that email has an account, a reset link is on its way. Check your spam folder too." };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const result = validate(resetSchema, Object.fromEntries(new FormData(form)));
    f.setErrors(result.errors ?? {});
    f.setStatus(null);
    if (result.errors) return focusFirstError(form);
    f.setBusy(true);
    try {
      await requestPasswordReset(result.data.email);
      f.setStatus(sent);
    } catch (err) {
      f.setStatus({ kind: "error", message: errorMessage(err) });
    }
    f.setBusy(false);
  }
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <Field label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
      <StatusMessage status={f.status} />
      <Button type="submit" loading={f.busy}>Send reset link</Button>
      <p><Link href="/sign-in" className="underline">Back to sign in</Link></p>
    </form>
  );
}
