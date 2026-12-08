import { describe, expect, it } from "vitest";
import { moderationRequestSchema, pairId, pairMembers } from "./model";

describe("pair IDs", () => {
  it("is the same in either order", () => expect(pairId("bob", "Ada")).toBe(pairId("Ada", "bob")));
  it("lists members in the ID's order", () => expect(pairMembers("b", "a")).toEqual(["a", "b"]));
  it("refuses self-pairs and separators", () => {
    expect(() => pairId("a", "a")).toThrow();
    expect(() => pairId("a_b", "c")).toThrow();
  });
});

describe("moderation requests", () => {
  const ok = (v: object) => moderationRequestSchema.safeParse({ targetUid: "u1", reason: "spam links", ...v }).success;
  it("requires days only for suspensions", () => {
    expect(ok({ action: "suspend", days: 7 })).toBe(true);
    expect(ok({ action: "suspend" })).toBe(false);
    expect(ok({ action: "ban", days: 7 })).toBe(false);
  });
  it("rejects paths in IDs and unknown fields", () => {
    expect(ok({ action: "warn", targetUid: "a/b" })).toBe(false);
    expect(ok({ action: "warn", role: "admin" })).toBe(false);
  });
});
