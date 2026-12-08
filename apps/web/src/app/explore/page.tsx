import type { Metadata } from "next";
import { TownArt } from "@/components/town-art";
import { Page } from "@/components/ui";

export const metadata: Metadata = { title: "Explore" };

export default function Explore() {
  return (
    <Page title="Explore the world" intro="A small placeholder area can be walked in now. Here is what is planned and how places will be labelled.">
      <div className="max-w-2xl"><TownArt /></div>
      <h2 className="mt-10">Planned areas</h2>
      <ul className="mt-3 max-w-prose list-disc space-y-2 pl-6">
        <li><strong>A first town square.</strong> An invented space for testing movement and meeting people.</li>
        <li><strong>Places inspired by Ikole-Ekiti.</strong> Added after research and permission.</li>
        <li><strong>A FUOYE Ikole Campus area.</strong> Awaiting research. No layout has been verified, and FUOYE has not endorsed this project.</li>
      </ul>
      <h2 className="mt-10">How places will be labelled</h2>
      <dl className="mt-3 max-w-prose space-y-2">
        <div><dt className="inline font-semibold">Verified: </dt><dd className="inline">checked against recorded sources.</dd></div>
        <div><dt className="inline font-semibold">Approximate: </dt><dd className="inline">based on a real place, with details simplified or unconfirmed.</dd></div>
        <div><dt className="inline font-semibold">Fictional: </dt><dd className="inline">invented for the game.</dd></div>
      </dl>
    </Page>
  );
}
