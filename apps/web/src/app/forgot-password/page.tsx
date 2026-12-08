import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm } from "@/components/auth-forms";
import { SetupNotice } from "@/components/setup-notice";
import { Page } from "@/components/ui";

export const metadata: Metadata = { title: "Reset your password" };

export default function Route() {
  return (
    <Page title="Reset your password" narrow>
      <SetupNotice />
      <Suspense fallback={<p role="status">Loading…</p>}><ResetForm /></Suspense>
    </Page>
  );
}
