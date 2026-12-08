"use client";
import { useState, type FormEvent } from "react";
import { profileSchema, validate, type FieldErrors, type StoredProfile } from "@ikole/shared";
import { saveProfile } from "@/lib/data";
import { errorMessage } from "@/lib/errors";
import { AvatarPicker, AvatarPreview } from "./avatar";
import { Button, Field, StatusMessage, type Status } from "./ui";

export function ProfileForm({ uid, profile, onSaved }: { uid: string; profile: StoredProfile; onSaved: (p: StoredProfile) => void }) {
  const [draft, setDraft] = useState(profile);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<StoredProfile>) => { setDraft({ ...draft, ...patch }); setStatus(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const result = validate(profileSchema, draft);
    setErrors(result.errors ?? {});
    setStatus(null);
    if (result.errors) return;
    setBusy(true);
    try {
      const saved = { ...result.data, username: profile.username };
      await saveProfile(uid, saved);
      onSaved(saved);
      setStatus({ kind: "success", message: "Profile saved." });
    } catch (err) {
      setStatus({ kind: "error", message: errorMessage(err) });
    }
    setBusy(false);
  }
  return (
    <form noValidate onSubmit={submit} className="grid gap-8 md:grid-cols-[auto_1fr]">
      <div className="justify-self-center md:justify-self-start"><AvatarPreview avatar={draft.avatar} size={220} /></div>
      <div className="max-w-lg space-y-4">
        <p className="text-muted">Username: <strong>@{profile.username}</strong> (cannot be changed)</p>
        <Field label="Display name" name="displayName" value={draft.displayName} onChange={(e) => change({ displayName: e.target.value })} error={errors.displayName} />
        <Field label="Short bio" name="bio" value={draft.bio} onChange={(e) => change({ bio: e.target.value })} error={errors.bio} hint="Optional. Up to 160 characters." />
        <AvatarPicker value={draft.avatar} onChange={(avatar) => change({ avatar })} />
        <StatusMessage status={status} />
        <Button type="submit" loading={busy}>Save profile</Button>
      </div>
    </form>
  );
}
