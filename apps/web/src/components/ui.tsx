import Link from "next/link";
import { useId, type ButtonHTMLAttributes, type ComponentProps, type InputHTMLAttributes, type ReactNode } from "react";

const base = "inline-flex min-h-11 items-center justify-center rounded-control px-5 font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const variants = {
  primary: "bg-indigo text-white hover:bg-indigo-dark",
  secondary: "border border-indigo text-indigo hover:bg-indigo-soft",
};
type Variant = keyof typeof variants;

export function Button({ variant = "primary", loading, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button {...props} disabled={disabled || loading} aria-busy={loading || undefined} className={`${base} ${variants[variant]}`}>
      {loading ? "Please wait…" : children}
    </button>
  );
}

export function ButtonLink({ variant = "primary", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...props} className={`${base} ${variants[variant]}`} />;
}

export function Field({ label, error, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: string }) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <input id={id} {...props} aria-invalid={error ? true : undefined} aria-describedby={describedBy}
        className={`min-h-11 w-full rounded-control border bg-surface px-3 ${error ? "border-danger" : "border-muted/50"}`} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Checkbox({ children, name, error }: { children: ReactNode; name: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-start gap-3">
        <input id={id} name={name} type="checkbox" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="mt-1 size-5 accent-indigo" />
        <label htmlFor={id}>{children}</label>
      </div>
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export type Status = { kind: "error" | "success"; message: string } | null;

export function StatusMessage({ status }: { status: Status }) {
  // The live region stays mounted so screen readers announce changes.
  return (
    <div aria-live="polite">
      {status && (
        <p role={status.kind === "error" ? "alert" : "status"}
          className={`rounded-control border-l-4 bg-surface px-4 py-3 ${status.kind === "error" ? "border-danger text-danger" : "border-leaf text-leaf"}`}>
          {status.message}
        </p>
      )}
    </div>
  );
}

export function Page({ title, intro, children, narrow }: { title: string; intro?: string; children: ReactNode; narrow?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-10 sm:py-14 ${narrow ? "max-w-md" : "max-w-5xl"}`}>
      <h1>{title}</h1>
      {intro && <p className="mt-3 max-w-prose text-lg text-muted">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}
