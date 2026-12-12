"use client";
import { useId, useState } from "react";
import { CONTACTS, FOODS, buyFood, eatFood, formatNaira, parseAmount, sendMoney, type Result, type Wallet } from "@ikole/shared";
import { DirectoryBrowser } from "@/components/directory-browser";
import { Button } from "@/components/ui";

type Tab = "wallet" | "kitchen" | "bag" | "directory";
const TABS: { id: Tab; label: string }[] = [{ id: "wallet", label: "Wallet" }, { id: "kitchen", label: "Kitchen" }, { id: "bag", label: "Bag" }, { id: "directory", label: "Streets" }];
type Props = { wallet: Wallet; apply: (change: (w: Wallet) => Result) => Result };

/** What is inside the phone: money, the kitchen, the bag and the street directory. */
export function PhoneApps({ wallet, apply }: Props) {
  const [tab, setTab] = useState<Tab>("wallet");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (change: (w: Wallet) => Result) => { const r = apply(change); setNote({ ok: r.ok, text: r.ok ? r.message : r.error }); return r.ok; };
  const bagCount = Object.values(wallet.bag).reduce((a, b) => a + b, 0);
  return (
    <div>
      <div role="group" aria-label="Phone apps" className="mb-4 grid grid-cols-4 gap-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setNote(null); }}
            className={`min-h-11 rounded-control px-1 text-sm font-semibold ${tab === t.id ? "bg-indigo text-white" : "bg-surface hover:bg-indigo-soft"}`}>
            {t.label}{t.id === "bag" && bagCount > 0 ? ` (${bagCount})` : ""}
          </button>
        ))}
      </div>
      {note && <p role="status" className={`mb-4 rounded-control border-l-4 bg-surface px-3 py-2 text-sm ${note.ok ? "border-leaf" : "border-harvest"}`}>{note.text}</p>}
      {tab === "wallet" && <WalletTab wallet={wallet} run={run} />}
      {tab === "kitchen" && <KitchenTab wallet={wallet} run={run} />}
      {tab === "bag" && <BagTab wallet={wallet} run={run} />}
      {tab === "directory" && <DirectoryBrowser />}
    </div>
  );
}

type Run = (change: (w: Wallet) => Result) => boolean;

function WalletTab({ wallet, run }: { wallet: Wallet; run: Run }) {
  const id = useId();
  const [to, setTo] = useState(CONTACTS[0].id);
  const [amount, setAmount] = useState("");
  const send = () => {
    const n = parseAmount(amount);
    if (n === null) return run(() => ({ ok: false, error: "Enter a whole amount above zero, like 2500." }));
    if (run((w) => sendMoney(w, to, n, Date.now()))) setAmount("");
  };
  return (
    <>
      <div className="rounded-panel border border-line bg-surface p-4">
        <p className="text-sm text-muted">Balance</p>
        <p className="font-display text-3xl font-bold">{formatNaira(wallet.balance)}</p>
        <p className="mt-1 text-xs text-muted">Game money. It isn&apos;t real money.</p>
      </div>
      <h3 className="mt-6 text-lg">Send money</h3>
      <label htmlFor={`${id}-to`} className="mt-2 block text-sm font-semibold">To</label>
      <select id={`${id}-to`} value={to} onChange={(e) => setTo(e.target.value)} className="min-h-11 w-full rounded-control border border-muted/50 bg-surface px-3">
        {CONTACTS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <label htmlFor={`${id}-amount`} className="mt-3 block text-sm font-semibold">Amount (₦)</label>
      <input id={`${id}-amount`} inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="2500"
        className="min-h-11 w-full rounded-control border border-muted/50 bg-surface px-3" />
      <div className="mt-3"><Button onClick={send}>Send</Button></div>
      <p className="mt-2 text-xs text-muted">These friends are computer-controlled for now. Sending to real players comes later.</p>
      <h3 className="mt-6 text-lg">History</h3>
      {wallet.history.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing yet.</p> : (
        <ul className="mt-2 space-y-2">
          {wallet.history.slice(0, 8).map((t) => (
            <li key={`${t.at}-${t.text}`} className="flex justify-between gap-3 rounded-control bg-surface px-3 py-2 text-sm">
              <span>{t.text}</span>
              <span className="font-semibold">{t.amount > 0 ? `-${formatNaira(t.amount)}` : "Free"}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function KitchenTab({ wallet, run }: { wallet: Wallet; run: Run }) {
  return (
    <>
      <p className="mb-3 text-sm text-muted">Buy food with your money. It goes into your bag when you take it.</p>
      <ul className="space-y-2">
        {FOODS.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-3 rounded-panel border border-line bg-surface p-3">
            <div><p className="font-semibold">{f.name}</p><p className="text-sm text-muted">{formatNaira(f.price)}</p></div>
            <Button variant="secondary" disabled={f.price > wallet.balance} onClick={() => run((w) => buyFood(w, f.id, Date.now()))}>Buy and take</Button>
          </li>
        ))}
      </ul>
    </>
  );
}

function BagTab({ wallet, run }: { wallet: Wallet; run: Run }) {
  const items = FOODS.filter((f) => (wallet.bag[f.id] ?? 0) > 0);
  if (items.length === 0) return <p className="text-muted">Your bag is empty. Buy something in the kitchen.</p>;
  return (
    <ul className="space-y-2">
      {items.map((f) => (
        <li key={f.id} className="flex items-center justify-between gap-3 rounded-panel border border-line bg-surface p-3">
          <p className="font-semibold">{f.name} <span className="text-muted">× {wallet.bag[f.id]}</span></p>
          <Button variant="secondary" onClick={() => run((w) => eatFood(w, f.id, Date.now()))}>Eat</Button>
        </li>
      ))}
    </ul>
  );
}
