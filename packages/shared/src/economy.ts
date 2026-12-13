// Game money: a wallet, sending money to friends, and buying food from the kitchen. All amounts are whole naira of game money.
// This is pure logic with no storage, so the same rules can later run on a server.

export const START_BALANCE = 50_000;
export const MAX_SEND = 1_000_000;
const HISTORY_LIMIT = 40;

export type Food = { id: string; name: string; price: number };
export const FOODS: Food[] = [
  { id: "jollof", name: "Jollof rice", price: 1_500 },
  { id: "plantain", name: "Fried plantain", price: 500 },
  { id: "moimoi", name: "Moi moi", price: 700 },
  { id: "egusi", name: "Pounded yam and egusi", price: 2_500 },
  { id: "akara", name: "Akara", price: 300 },
  { id: "suya", name: "Suya", price: 1_800 },
  { id: "pap", name: "Pap and akara", price: 600 },
  { id: "zobo", name: "Zobo drink", price: 400 },
];
export type Contact = { id: string; name: string };
/** Friends who live in the game. They are computer-controlled for now: sending to real players needs accounts and a server. */
export const CONTACTS: Contact[] = [
  { id: "mama-tola", name: "Mama Tola" },
  { id: "ade", name: "Ade" },
  { id: "folake", name: "Folake" },
  { id: "chief-ojo", name: "Chief Ojo" },
];

export type Tx = { kind: "send" | "buy" | "eat" | "pay" | "reward"; text: string; amount: number; at: number };
export type Wallet = { balance: number; bag: Record<string, number>; history: Tx[] };
export type Result = { ok: true; wallet: Wallet; message: string } | { ok: false; error: string };

export const newWallet = (): Wallet => ({ balance: START_BALANCE, bag: {}, history: [] });
export const formatNaira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const food = (id: string) => FOODS.find((f) => f.id === id);
const contact = (id: string) => CONTACTS.find((c) => c.id === id);
const log = (w: Wallet, tx: Tx): Tx[] => [tx, ...w.history].slice(0, HISTORY_LIMIT);

/** "2,500" or "2500" becomes 2500. Anything else (letters, decimals, negatives, empty) is null. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d{1,9}$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

export function sendMoney(w: Wallet, contactId: string, amount: number, now: number): Result {
  const to = contact(contactId);
  if (!to) return { ok: false, error: "Pick who to send to." };
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "Enter a whole amount above zero." };
  if (amount > MAX_SEND) return { ok: false, error: `You can send up to ${formatNaira(MAX_SEND)} at a time.` };
  if (amount > w.balance) return { ok: false, error: "You don't have enough money for that." };
  const wallet = { ...w, balance: w.balance - amount, history: log(w, { kind: "send", text: `Sent to ${to.name}`, amount, at: now }) };
  return { ok: true, wallet, message: `Sent ${formatNaira(amount)} to ${to.name}.` };
}

export function buyFood(w: Wallet, foodId: string, now: number, qty = 1): Result {
  const item = food(foodId);
  if (!item) return { ok: false, error: "That isn't on the menu." };
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) return { ok: false, error: "Choose between 1 and 20." };
  const cost = item.price * qty;
  if (cost > w.balance) return { ok: false, error: `${item.name} costs ${formatNaira(cost)}. You don't have enough.` };
  const wallet = { balance: w.balance - cost, bag: { ...w.bag, [item.id]: (w.bag[item.id] ?? 0) + qty }, history: log(w, { kind: "buy", text: `Bought ${item.name}`, amount: cost, at: now }) };
  return { ok: true, wallet, message: `You took ${item.name} (${formatNaira(cost)}). It's in your bag.` };
}

export function eatFood(w: Wallet, foodId: string, now: number): Result {
  const item = food(foodId);
  if (!item || (w.bag[foodId] ?? 0) < 1) return { ok: false, error: "You don't have that." };
  const bag = { ...w.bag, [foodId]: w.bag[foodId] - 1 };
  if (bag[foodId] === 0) delete bag[foodId];
  return { ok: true, wallet: { ...w, bag, history: log(w, { kind: "eat", text: `Ate ${item.name}`, amount: 0, at: now }) }, message: `You ate ${item.name}.` };
}

/** Pays for a service, such as a vehicle repair. */
export function payFor(w: Wallet, amount: number, text: string, now: number): Result {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "That price isn't valid." };
  if (amount > w.balance) return { ok: false, error: `That costs ${formatNaira(amount)}. You don't have enough.` };
  return { ok: true, wallet: { ...w, balance: w.balance - amount, history: log(w, { kind: "pay", text: text.slice(0, 80), amount, at: now }) }, message: `Paid ${formatNaira(amount)}: ${text}.` };
}
/** Game money earned for exploring (discovering streets, finishing challenges). Never real money. */
export function reward(w: Wallet, amount: number, text: string, now: number): Result {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000) return { ok: false, error: "That reward isn't valid." };
  return { ok: true, wallet: { ...w, balance: w.balance + amount, history: log(w, { kind: "reward", text: text.slice(0, 80), amount, at: now }) }, message: `+${formatNaira(amount)}: ${text}` };
}

/** Turns whatever was saved on the device back into a valid wallet, so edited or damaged data can't break the game. */
export function sanitiseWallet(raw: unknown): Wallet {
  if (typeof raw !== "object" || raw === null) return newWallet();
  const r = raw as Record<string, unknown>;
  const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  const balance = whole(r.balance, 1_000_000_000_000);
  if (balance === null) return newWallet();
  const bag: Record<string, number> = {};
  if (typeof r.bag === "object" && r.bag !== null) for (const f of FOODS) { const c = whole((r.bag as Record<string, unknown>)[f.id], 999); if (c) bag[f.id] = c; }
  const history = Array.isArray(r.history) ? r.history.flatMap((t): Tx[] => {
    const x = t as Record<string, unknown>;
    const kind = x?.kind, text = x?.text;
    const amount = whole(x?.amount, 1_000_000_000_000), at = whole(x?.at, 8.64e15);
    return (kind === "send" || kind === "buy" || kind === "eat" || kind === "pay" || kind === "reward") && typeof text === "string" && amount !== null && at !== null
      ? [{ kind, text: text.slice(0, 80), amount, at }] : [];
  }).slice(0, HISTORY_LIMIT) : [];
  return { balance, bag, history };
}
