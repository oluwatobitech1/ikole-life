"use client";
import { useEffect, useId, useState, type RefObject } from "react";
import { BOUNDS, CONTACTS, DESTINATIONS, FOODS, ROADS, buyFood, eatFood, formatNaira, parseAmount, sendMoney, type Landmark, type Result, type Route, type Wallet } from "@ikole/shared";
import { DirectoryBrowser } from "@/components/directory-browser";
import { Button } from "@/components/ui";
import type { Position } from "./player";

type Tab = "wallet" | "kitchen" | "bag" | "map" | "directory";
const TABS: { id: Tab; label: string }[] = [{ id: "wallet", label: "Wallet" }, { id: "kitchen", label: "Kitchen" }, { id: "bag", label: "Bag" }, { id: "map", label: "Map" }, { id: "directory", label: "Streets" }];
export type Nav = { position: RefObject<Position>; dest: Landmark | null; route: Route | null; onGo: (d: Landmark) => void; onStop: () => void };
type Props = { wallet: Wallet; apply: (change: (w: Wallet) => Result) => Result; nav: Nav };

/** What is inside the phone: money, the kitchen, the bag and the street directory. */
export function PhoneApps({ wallet, apply, nav }: Props) {
  const [tab, setTab] = useState<Tab>("wallet");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (change: (w: Wallet) => Result) => { const r = apply(change); setNote({ ok: r.ok, text: r.ok ? r.message : r.error }); return r.ok; };
  const bagCount = Object.values(wallet.bag).reduce((a, b) => a + b, 0);
  return (
    <div>
      <div role="group" aria-label="Phone apps" className="mb-4 grid grid-cols-5 gap-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setNote(null); }}
            className={`min-h-11 rounded-control px-0.5 text-xs font-semibold ${tab === t.id ? "bg-indigo text-white" : "bg-surface hover:bg-indigo-soft"}`}>
            {t.label}{t.id === "bag" && bagCount > 0 ? ` (${bagCount})` : ""}
          </button>
        ))}
      </div>
      {note && <p role="status" className={`mb-4 rounded-control border-l-4 bg-surface px-3 py-2 text-sm ${note.ok ? "border-leaf" : "border-harvest"}`}>{note.text}</p>}
      {tab === "wallet" && <WalletTab wallet={wallet} run={run} />}
      {tab === "kitchen" && <KitchenTab wallet={wallet} run={run} />}
      {tab === "bag" && <BagTab wallet={wallet} run={run} />}
      {tab === "map" && <MapTab nav={nav} />}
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

/** A map of the roads with where you are, and a list of places to be guided to. */
function MapTab({ nav }: { nav: Nav }) {
  const id = useId();
  const [pick, setPick] = useState(DESTINATIONS[0]?.name ?? "");
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const me = nav.position.current;
  const w = BOUNDS.maxX - BOUNDS.minX, h = BOUNDS.maxZ - BOUNDS.minZ;
  const chosen = DESTINATIONS.find((d) => d.name === pick);
  return (
    <>
      <svg viewBox={`${BOUNDS.minX} ${BOUNDS.minZ} ${w} ${h}`} role="img" aria-label="Map of the roads, with your position" className="w-full rounded-panel border border-line bg-[#e9efe2]">
        {ROADS.map((r, i) => <polyline key={i} points={r.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={r.width >= 6 ? "#8b8f94" : "#b9bcc0"} strokeWidth={r.width * 1.8} strokeLinecap="round" strokeLinejoin="round" />)}
        {nav.route && <polyline points={nav.route.points.map((p) => p.join(",")).join(" ")} fill="none" stroke="#ffb703" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />}
        {DESTINATIONS.filter((d) => d.major).map((d) => <circle key={d.name} cx={d.x} cy={d.z} r={7} fill="#26347a" />)}
        {nav.dest && <circle cx={nav.dest.x} cy={nav.dest.z} r={13} fill="none" stroke="#d62828" strokeWidth={5} />}
        <circle cx={me.x} cy={me.z} r={11} fill="#e8761f" stroke="#fff" strokeWidth={4} />
      </svg>
      <p className="mt-2 text-xs text-muted">Orange dot: you. Blue dots: main places. Gold line: your route.</p>
      <label htmlFor={`${id}-dest`} className="mt-4 block text-sm font-semibold">Where do you want to go?</label>
      <select id={`${id}-dest`} value={pick} onChange={(e) => setPick(e.target.value)} className="min-h-11 w-full rounded-control border border-muted/50 bg-surface px-3">
        {DESTINATIONS.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
      </select>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => chosen && nav.onGo(chosen)}>Guide me there</Button>
        {nav.dest && <Button variant="secondary" onClick={nav.onStop}>Stop guiding</Button>}
      </div>
      <p className="mt-3 text-xs text-muted">Follow the gold line on the ground. It updates if you take a different way. Positions of places are still estimates.</p>
    </>
  );
}
