"use client";
import { Gate } from "@/components/gate";
import { Page } from "@/components/ui";
import { Entrance } from "@/world/entrance";

export default function Route() {
  return (
    <Gate need="ready">
      {({ profile }) => profile && (
        <Page title="Town of Ikole" intro="A prototype of the town, laid out from a map: main roads, the stadium, the medical centre and more. The buildings are placeholders, not real buildings.">
          <Entrance avatar={profile.avatar} name={profile.displayName} />
        </Page>
      )}
    </Gate>
  );
}
