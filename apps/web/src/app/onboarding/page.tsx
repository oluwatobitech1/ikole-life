"use client";
import { Gate } from "@/components/gate";
import { Onboarding } from "@/components/onboarding";
import { Page } from "@/components/ui";

export default function Route() {
  return (
    <Gate need="onboarding">
      {({ uid, setProfile }) => <Page title="Set up your profile"><Onboarding key={uid} uid={uid} onDone={setProfile} /></Page>}
    </Gate>
  );
}
