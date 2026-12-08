import { isConfigured } from "@/lib/firebase";

export function SetupNotice() {
  if (isConfigured) return null;
  return <p className="mb-4 rounded-control border-2 border-laterite bg-surface px-4 py-3">Accounts are not set up on this site yet, so this form cannot be used. Site owner: see the README.</p>;
}
