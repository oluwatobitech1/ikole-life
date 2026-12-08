import { describe, expect, it } from "vitest";
import { profileSchema, USERNAME_PATTERN } from "../../shared/src/index";
import { SEED_USERS } from "./seed-data";

describe("seed data", () => {
  it("uses only reserved example addresses and clearly fictional names", () => {
    for (const u of SEED_USERS) {
      expect(u.email).toMatch(/@example\.com$/);
      expect(u.profile.displayName).toMatch(/^Test /);
      expect(u.uid).not.toContain("_");
    }
  });
  it("matches the profile schema", () => {
    for (const u of SEED_USERS) {
      expect(profileSchema.safeParse(u.profile).success).toBe(true);
      expect(u.profile.username).toMatch(USERNAME_PATTERN);
    }
  });
});
