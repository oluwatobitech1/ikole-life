"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  basicsSchema, consentSchema, DEFAULT_AVATAR, identitySchema, onboardingSchema, validate,
  type Avatar, type FieldErrors, type StoredProfile,
} from "@ikole/shared";
import { removeAccount } from "@/lib/auth-actions";
import { completeOnboarding, isUsernameFree, loadProfile } from "@/lib/data";
import { errorCode, errorMessage } from "@/lib/errors";
import { useAuth } from "./auth-provider";
import { AvatarPicker, AvatarPreview } from "./avatar";
import { Button, Checkbox, Field, StatusMessage, type Status } from "./ui";

const STEPS = ["Your name", "About you", "Your avatar", "Community rules"];
type Draft = { displayName: string; username: string; birthDate: string; bio: string; avatar: Avatar };

// Survives a refresh in this tab. The date of birth is deliberately left out.
const key = (uid: string) => `onboarding:${uid}`;
function restore(uid: string, name: string): Draft {
  const empty: Draft = { displayName: name.slice(0, 30), username: "", birthDate: "", bio: "", avatar: DEFAULT_AVATAR };
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(uid)) ?? "{}");
    // An older draft may lack newer avatar fields.
    return { ...empty, ...saved, avatar: { ...DEFAULT_AVATAR, ...saved.avatar } };
  } catch {
    return empty;
  }
}
const taken = "That username is taken. Try another.";

export function Onboarding({ uid, onDone }: { uid: string; onDone: (p: StoredProfile) => void }) {
  const { user } = useAuth();
  const [draft, setDraft] = useState(() => restore(uid, user?.displayName ?? ""));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const [underAge, setUnderAge] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    try {
      sessionStorage.setItem(key(uid), JSON.stringify({ ...draft, birthDate: undefined }));
    } catch { /* storage unavailable: a refresh starts again */ }
  }, [uid, draft]);
  // Tell keyboard and screen reader users that the step changed.
  useEffect(() => { if (first.current) first.current = false; else heading.current?.focus(); }, [step]);

  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const go = (to: number) => { setErrors({}); setStatus(null); setStep(to); };

  async function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const consent = { acceptGuidelines: data.get("acceptGuidelines") === "on", acceptPrivacy: data.get("acceptPrivacy") === "on" };
    const result = step === 0 ? validate(identitySchema, draft)
      : step === 1 ? validate(basicsSchema, draft)
      : step === 3 ? validate(consentSchema, consent)
      : { errors: undefined };
    setErrors(result.errors ?? {});
    setStatus(null);
    setUnderAge(step === 1 && /18 or older/.test(result.errors?.birthDate ?? ""));
    if (result.errors) {
      requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    if (step === 1 || step === 2) return go(step + 1);

    setBusy(true);
    const username = draft.username.trim().toLowerCase();
    try {
      if (step === 0) {
        if (await isUsernameFree(username)) go(1);
        else setErrors({ username: taken });
      } else {
        const all = validate(onboardingSchema, { ...draft, ...consent });
        // A refresh clears the date of birth, so send the person back for it.
        if (all.errors) {
          go(all.errors.birthDate || all.errors.bio ? 1 : 0);
          setErrors(all.errors);
        } else {
          const profile = await completeOnboarding(uid, all.data);
          try { sessionStorage.removeItem(key(uid)); } catch { /* nothing to clear */ }
          onDone(profile);
          return;
        }
      }
    } catch (err) {
      // It may already be complete: a slow save that finished late, or another tab or device.
      const saved = step === 3 ? await loadProfile(uid).catch(() => null) : null;
      if (saved) return onDone(saved);
      // The name may have been taken since step 1.
      if (step === 3 && errorCode(err) === "permission-denied" && !(await isUsernameFree(username).catch(() => true))) {
        go(0);
        setErrors({ username: taken });
      } else setStatus({ kind: "error", message: errorMessage(err) });
    }
    setBusy(false);
  }

  async function remove() {
    if (!user) return;
    setStatus(null);
    try {
      // Never delete a sign-in that has since completed onboarding elsewhere.
      const saved = await loadProfile(uid);
      if (saved) return onDone(saved);
      await removeAccount(user);
    } catch (e) {
      setStatus({ kind: "error", message: errorMessage(e) });
    }
  }

  return (
    <form noValidate onSubmit={next} className="max-w-lg space-y-4">
      <p className="text-sm font-semibold text-muted">Step {step + 1} of {STEPS.length}</p>
      <h2 ref={heading} tabIndex={-1}>{STEPS[step]}</h2>

      {step === 0 && (
        <>
          <Field label="Display name" name="displayName" autoComplete="nickname" value={draft.displayName} onChange={(e) => change({ displayName: e.target.value })} error={errors.displayName} hint="Other players will see this. You can change it later." />
          <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} value={draft.username} onChange={(e) => change({ username: e.target.value })} error={errors.username} hint="Unique, and cannot be changed. Letters, numbers and _." />
        </>
      )}
      {step === 1 && (
        <>
          <Field label="Date of birth" name="birthDate" type="date" autoComplete="bday" value={draft.birthDate} onChange={(e) => change({ birthDate: e.target.value })} error={errors.birthDate} hint="You must be 18 or older. This is kept private." />
          <Field label="Short bio" name="bio" value={draft.bio} onChange={(e) => change({ bio: e.target.value })} error={errors.bio} hint="Optional. Up to 160 characters." />
          {underAge && (
            <div className="space-y-2">
              <p>Ikole Life is for adults only. If this date is correct, you can delete the sign-in you just created.</p>
              <Button type="button" variant="secondary" onClick={remove}>Delete my account</Button>
            </div>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <p className="text-muted">Keep the default or make it yours.</p>
          <AvatarPreview avatar={draft.avatar} size={160} />
          <AvatarPicker value={draft.avatar} onChange={(avatar) => change({ avatar })} />
        </>
      )}
      {step === 3 && (
        <>
          <p className="text-muted">These are drafts and will change before launch.</p>
          <Checkbox name="acceptGuidelines" error={errors.acceptGuidelines}>
            I will follow the <Link href="/guidelines" target="_blank" className="underline">community guidelines</Link>.
          </Checkbox>
          <Checkbox name="acceptPrivacy" error={errors.acceptPrivacy}>
            I have read the <Link href="/privacy" target="_blank" className="underline">privacy notice</Link> and accept the <Link href="/terms" target="_blank" className="underline">terms</Link>.
          </Checkbox>
        </>
      )}

      <StatusMessage status={status} />
      <div className="flex flex-wrap gap-3">
        {step > 0 && <Button type="button" variant="secondary" onClick={() => go(step - 1)} disabled={busy}>Back</Button>}
        <Button type="submit" loading={busy}>{step === STEPS.length - 1 ? "Finish" : "Continue"}</Button>
      </div>
    </form>
  );
}
