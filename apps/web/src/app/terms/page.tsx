import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms" };

export default function Doc() {
  return <LegalPage title="Terms" sections={[
    ["Who can use Ikole Life", "People aged 18 or older."],
    ["Your account", "Keep your password private. You are responsible for activity on your account."],
    ["The service", "Ikole Life is in development. Features may change or stop without notice."],
    ["Still to be written", "Operator identity, content ownership, suspension, liability and governing law."],
  ]} />;
}
