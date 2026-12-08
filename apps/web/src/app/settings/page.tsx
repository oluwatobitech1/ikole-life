"use client";
import { ProfileForm } from "@/components/profile-form";
import { Gate } from "@/components/gate";
import { ButtonLink, Page } from "@/components/ui";

export default function Settings() {
  return (
    <Gate need="ready">
      {({ uid, profile, setProfile }) => profile && (
        <Page title="Profile and avatar">
          <ProfileForm key={uid} uid={uid} profile={profile} onSaved={setProfile} />
          <section className="mt-10 max-w-prose space-y-3">
            <h2 className="text-xl font-semibold">Controls</h2>
            <p>Camera speed, steady camera and the walking pad side are in the menu inside the world. You can also watch the short controls tutorial again.</p>
            <ButtonLink href="/world?tutorial=1" variant="secondary">Show the controls tutorial again</ButtonLink>
          </section>
        </Page>
      )}
    </Gate>
  );
}
