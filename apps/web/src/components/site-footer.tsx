import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted">
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {[["/guidelines", "Community guidelines"], ["/privacy", "Privacy"], ["/terms", "Terms"]].map(([href, label]) => (
            <li key={href}><Link href={href} className="underline underline-offset-4">{label}</Link></li>
          ))}
        </ul>
        <p className="mt-4 max-w-prose">Ikole Life is an independent project in development. It is not affiliated with or endorsed by the Federal University Oye-Ekiti (FUOYE) or any government body.</p>
      </div>
    </footer>
  );
}
