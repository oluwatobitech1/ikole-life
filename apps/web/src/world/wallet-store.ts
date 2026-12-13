"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { newWallet, sanitiseWallet, type Result, type Wallet } from "@ikole/shared";

const KEY = "ikole:wallet";
const load = (): Wallet => { try { const raw = localStorage.getItem(KEY); return raw ? sanitiseWallet(JSON.parse(raw)) : newWallet(); } catch { return newWallet(); } };
const save = (w: Wallet) => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* not saved this time */ } };

/**
 * The player's wallet, kept on this device. Game money only: anyone can edit browser storage, so real prizes or
 * rankings must never depend on it. Moving it to a server is the step that makes it safe for that.
 */
export function useWallet() {
  const [wallet, setWallet] = useState<Wallet>(newWallet);
  const current = useRef(wallet);
  // Loaded after mounting, because browser storage doesn't exist during server rendering.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one read on arrival, not a render loop
  useEffect(() => { const w = load(); current.current = w; setWallet(w); }, []);
  const apply = useCallback((change: (w: Wallet) => Result): Result => {
    const r = change(current.current);
    if (r.ok) { current.current = r.wallet; setWallet(r.wallet); save(r.wallet); }
    return r;
  }, []);
  return { wallet, apply };
}
