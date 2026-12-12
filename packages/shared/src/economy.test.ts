import { describe, expect, it } from "vitest";
import { FOODS, MAX_SEND, START_BALANCE, buyFood, eatFood, formatNaira, newWallet, parseAmount, sanitiseWallet, sendMoney } from "./economy";

const ok = <T extends { ok: boolean }>(r: T) => { expect(r.ok).toBe(true); return r as Extract<T, { ok: true }>; };

describe("economy", () => {
  it("starts with money and an empty bag", () => {
    expect(newWallet()).toEqual({ balance: START_BALANCE, bag: {}, history: [] });
  });
  it("reads amounts people type", () => {
    expect(parseAmount("2,500")).toBe(2500);
    expect(parseAmount(" 300 ")).toBe(300);
    for (const bad of ["", "0", "-5", "1.5", "abc", "1e6", "1234567890"]) expect(parseAmount(bad)).toBeNull();
  });
  it("sends money and records it", () => {
    const r = ok(sendMoney(newWallet(), "ade", 1000, 1));
    expect(r.wallet.balance).toBe(START_BALANCE - 1000);
    expect(r.wallet.history[0]).toMatchObject({ kind: "send", amount: 1000 });
  });
  it("refuses bad sends and never goes below zero", () => {
    const w = newWallet();
    for (const [id, amount] of [["nobody", 10], ["ade", 0], ["ade", -4], ["ade", 2.5], ["ade", MAX_SEND + 1], ["ade", START_BALANCE + 1]] as const) {
      const r = sendMoney(w, id, amount, 1);
      expect(r.ok).toBe(false);
    }
  });
  it("buys food into the bag, then eats it", () => {
    const jollof = FOODS.find((f) => f.id === "jollof")!;
    const bought = ok(buyFood(newWallet(), "jollof", 1, 2));
    expect(bought.wallet.balance).toBe(START_BALANCE - jollof.price * 2);
    expect(bought.wallet.bag).toEqual({ jollof: 2 });
    const ate = ok(eatFood(bought.wallet, "jollof", 3));
    expect(ate.wallet.bag).toEqual({ jollof: 1 });
    expect(ok(eatFood(ate.wallet, "jollof", 4)).wallet.bag).toEqual({});
    expect(eatFood(newWallet(), "jollof", 1).ok).toBe(false);
  });
  it("cannot buy what it cannot afford or what is not on the menu", () => {
    expect(buyFood({ ...newWallet(), balance: 100 }, "egusi", 1).ok).toBe(false);
    expect(buyFood(newWallet(), "caviar", 1).ok).toBe(false);
    expect(buyFood(newWallet(), "jollof", 1, 0).ok).toBe(false);
  });
  it("repairs damaged saved data", () => {
    expect(sanitiseWallet(null)).toEqual(newWallet());
    expect(sanitiseWallet({ balance: -5 })).toEqual(newWallet());
    const w = sanitiseWallet({ balance: 10, bag: { jollof: 2, fake: 9, suya: -1 }, history: [{ kind: "x" }, { kind: "buy", text: "ok", amount: 5, at: 1 }] });
    expect(w).toEqual({ balance: 10, bag: { jollof: 2 }, history: [{ kind: "buy", text: "ok", amount: 5, at: 1 }] });
  });
  it("formats naira", () => { expect(formatNaira(1500)).toBe("₦1,500"); });
});
