import { Page } from "./ui";

export function LegalPage({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <Page title={title}>
      <p className="max-w-prose rounded-control border-2 border-laterite bg-surface px-4 py-3 font-semibold">
        Placeholder draft, awaiting legal review. It is not final and should not be relied on.
      </p>
      {sections.map(([heading, text]) => (
        <section key={heading} className="mt-8 max-w-prose">
          <h2>{heading}</h2>
          <p className="mt-2 text-muted">{text}</p>
        </section>
      ))}
    </Page>
  );
}
