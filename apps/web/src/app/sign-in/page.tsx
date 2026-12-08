import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth-forms";
import { SetupNotice } from "@/components/setup-notice";
import { Page } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in" };

export default function Route() {
  return (
    <Page title="Sign in" narrow>
      <SetupNotice />
      <Suspense fallback={<p role="status">Loading…</p>}><SignInForm /></Suspense>
    </Page>
  );
}
