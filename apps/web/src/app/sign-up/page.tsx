import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/auth-forms";
import { SetupNotice } from "@/components/setup-notice";
import { Page } from "@/components/ui";

export const metadata: Metadata = { title: "Create account" };

export default function Route() {
  return (
    <Page title="Create account" narrow>
      <SetupNotice />
      <Suspense fallback={<p role="status">Loading…</p>}><SignUpForm /></Suspense>
    </Page>
  );
}
