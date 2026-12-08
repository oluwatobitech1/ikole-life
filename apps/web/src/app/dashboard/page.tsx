"use client";
import { AvatarPreview } from "@/components/avatar";
import { Gate } from "@/components/gate";
import { ButtonLink, Page } from "@/components/ui";

export default function Dashboard() {
  return (
    <Gate need="ready">
      {({ profile, email }) => profile && (
        <Page title={`Welcome, ${profile.displayName}`}>
          <div className="flex flex-wrap items-center gap-6 rounded-panel border border-line bg-surface p-6">
            <AvatarPreview avatar={profile.avatar} size={128} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="wrap-break-word">{profile.bio || "You haven't added a bio yet."}</p>
              <p className="mt-2 text-sm wrap-break-word text-muted">@{profile.username} · {email}</p>
              <div className="mt-4"><ButtonLink href="/settings">Edit profile and avatar</ButtonLink></div>
            </div>
          </div>
          <h2 className="mt-10">The world</h2>
          <p className="mt-2 max-w-prose text-muted">A prototype of the town is ready to walk around. It is single player for now: chat and friends are not built yet.</p>
          <div className="mt-4 flex flex-wrap gap-3"><ButtonLink href="/world">Enter Ikole Life</ButtonLink><ButtonLink href="/explore" variant="secondary">See what is planned</ButtonLink></div>
        </Page>
      )}
    </Gate>
  );
}
