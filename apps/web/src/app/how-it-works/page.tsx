import type { Metadata } from "next";
import { ButtonLink, Page } from "@/components/ui";

export const metadata: Metadata = { title: "How it works" };

const steps = [
  ["Create an account", "Sign up with your email, verify it, and set up your profile. You must be 18 or older.", "Available now"],
  ["Build your avatar", "Choose skin tone, hair and outfit colour in Settings.", "Available now"],
  ["Enter the world", "Walk around with keyboard and mouse, or touch controls.", "Not built yet"],
  ["Meet your neighbours", "See other players, chat in public and make friends.", "Not built yet"],
];

export default function HowItWorks() {
  return (
    <Page title="How it works" intro="Four steps from sign-up to town life. The first two work today.">
      <ol className="max-w-prose list-decimal space-y-5 pl-6">
        {steps.map(([title, text, state]) => (
          <li key={title}>
            <h2 className="text-lg">{title}</h2>
            <p className="text-muted">{text} <strong className="text-ink">{state}.</strong></p>
          </li>
        ))}
      </ol>
      <div className="mt-8"><ButtonLink href="/sign-up">Create account</ButtonLink></div>
    </Page>
  );
}
