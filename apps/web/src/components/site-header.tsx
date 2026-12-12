import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center px-4 py-3">
        <Link href="/" className="font-display text-xl font-bold text-indigo">Ikole Life</Link>
      </nav>
    </header>
  );
}
