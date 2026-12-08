"use client";
import { Gate } from "@/components/gate";
import { Page } from "@/components/ui";
import { VerifyEmail } from "@/components/verify-email";

export default function Route() {
  return (
    <Gate need="unverified">
      {({ email }) => <Page title="Verify your email" narrow><VerifyEmail email={email} /></Page>}
    </Gate>
  );
}
