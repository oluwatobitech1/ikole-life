import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Community guidelines" };

export default function Doc() {
  return <LegalPage title="Community guidelines" sections={[
    ["Be respectful", "No harassment, hate speech, threats or bullying."],
    ["Protect privacy", "Do not share anyone's address, phone number, photos or other personal details without permission."],
    ["Keep it safe", "No sexual content involving minors, no scams, no impersonation and nothing illegal."],
    ["Reporting and enforcement", "To be written. Reporting tools and moderators must be in place before public chat opens."],
  ]} />;
}
