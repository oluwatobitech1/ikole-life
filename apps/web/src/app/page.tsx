import { TownArt } from "@/components/town-art";
import { ButtonLink } from "@/components/ui";

const features = [
  ["Make it yours", "Pick a name and put together your avatar.", "Available now"],
  ["Walk the town", "Try a small placeholder area on a phone or computer.", "Prototype"],
  ["Meet people", "See other players move, chat, and add friends.", "Planned"],
  ["Stay safe", "Block, report and human moderation, ready before chat opens.", "Planned"],
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <div className="grid items-center gap-8 md:grid-cols-[2fr_3fr]">
        <div>
          <h1>Your Town. Your People. Your World.</h1>
          <p className="mt-4 text-lg text-muted">Ikole Life is a virtual world in your browser, inspired by Ikole-Ekiti. It is being built now: you can create an account and your avatar, and walk around a small prototype area.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/sign-up">Create account</ButtonLink>
            <ButtonLink href="/how-it-works" variant="secondary">See how it works</ButtonLink>
          </div>
        </div>
        <TownArt />
      </div>
      <h2 className="mt-16">What you can do, and what is coming</h2>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {features.map(([title, text, state]) => (
          <li key={title} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr_8rem] sm:items-baseline sm:gap-4">
            <h3>{title}</h3>
            <p className="text-muted">{text}</p>
            <p className={`text-sm font-semibold sm:text-right ${state !== "Available now" ? "text-laterite" : "text-leaf"}`}>{state}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
