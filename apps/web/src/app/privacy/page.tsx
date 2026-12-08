import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy" };

export default function Doc() {
  return <LegalPage title="Privacy" sections={[
    ["What is collected now", "Your email address, display name, username, date of birth, bio and avatar choices, and when you accepted these drafts. Google sign-in also shares your basic Google account details."],
    ["Why", "To run your account, check that you are 18 or older and show your profile."],
    ["Where it is kept", "In Google Firebase services, which may store data outside Nigeria. The legal basis for this needs review."],
    ["Your choices", "Access, correction, export and deletion processes are not built yet. A contact address must be added here."],
    ["Still to be decided", "Data controller, retention periods and obligations under the Nigeria Data Protection Act 2023."],
  ]} />;
}
