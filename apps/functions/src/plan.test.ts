import { describe, expect, it } from "vitest";
import { planModeration } from "./plan";

const now = new Date("2026-12-05T00:00:00Z");
const run = (over: Partial<Parameters<typeof planModeration>[0]> = {}) =>
  planModeration({ actorUid: "mod", actorRole: "moderator", targetRole: undefined, now, request: { targetUid: "u1", action: "ban", reason: "abuse" }, ...over });

describe("moderation planning", () => {
  it("refuses ordinary users", () => expect(() => run({ actorRole: undefined })).toThrow("Moderators only"));
  it("refuses self-moderation", () => expect(() => run({ actorUid: "u1" })).toThrow("yourself"));
  it("lets only admins act on staff", () => {
    expect(() => run({ targetRole: "moderator" })).toThrow("admin");
    expect(() => run({ targetRole: "moderator", actorRole: "admin" })).not.toThrow();
  });
  it("bans without an end date and disables sign-in", () => {
    expect(run()).toMatchObject({ sanction: { set: { type: "ban", until: null } }, disableSignIn: true });
  });
  it("sets a suspension end date", () => {
    expect(run({ request: { targetUid: "u1", action: "suspend", days: 7, reason: "abuse" } }).until?.toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });
  it("lifts a sanction", () => {
    expect(run({ request: { targetUid: "u1", action: "lift", reason: "appeal" } })).toMatchObject({ sanction: "delete", disableSignIn: false });
  });
  it("closes a dismissed report without sanction", () => {
    expect(run({ request: { targetUid: "u1", action: "dismiss", reason: "no breach", reportId: "r1" } })).toMatchObject({ sanction: null, disableSignIn: null, reportStatus: "dismissed" });
  });
});
