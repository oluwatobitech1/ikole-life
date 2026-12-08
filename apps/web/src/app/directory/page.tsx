import type { Metadata } from "next";
import { DIRECTORY, DIRECTORY_LINKS, NEIGHBOURHOODS } from "@ikole/shared";
import { DirectoryBrowser } from "@/components/directory-browser";
import { Page } from "@/components/ui";

export const metadata: Metadata = { title: "Street directory" };

export default function Directory() {
  return (
    <Page title="Ikole-Ekiti street directory" intro={`${DIRECTORY.length} street, road and place names in ${NEIGHBOURHOODS.length} neighbourhoods. Each name is tagged with its neighbourhood.`}>
      <p role="note" className="mb-8 max-w-prose rounded-control border-l-4 border-harvest bg-surface px-4 py-3">
        <strong>Unverified.</strong> This is a preliminary list, not an official or complete street register. Some names may be alternate spellings or repeat across neighbourhoods, and the neighbourhood grouping is indicative, not surveyed. It has names only, with no directions or exact locations. Confirm with a current map, local residents or the local government authority before using it for deliveries, records or navigation.
      </p>
      <DirectoryBrowser />
      <h2 className="mt-12">Online maps</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        {DIRECTORY_LINKS.map((l) => <li key={l.url}><a href={l.url} rel="noopener noreferrer" target="_blank" className="underline underline-offset-4">{l.label}</a></li>)}
      </ul>
    </Page>
  );
}
