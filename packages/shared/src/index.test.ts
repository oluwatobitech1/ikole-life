import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { accessState, AVATAR_LABELS, AVATAR_OPTIONS, basicsSchema, consentSchema, DEFAULT_AVATAR, identitySchema, isOldEnough, POLICY_VERSION, profileSchema, RESERVED_USERNAMES, safeNextPath, signInSchema, signUpSchema, USERNAME_PATTERN, validate } from "./index";

const today = new Date("2026-12-05T12:00:00Z");

describe("age check", () => {
  it("allows someone on their 18th birthday", () => expect(isOldEnough("2008-12-05", today)).toBe(true));
  it("refuses someone a day short of 18", () => expect(isOldEnough("2008-12-06", today)).toBe(false));
  it("refuses impossible and malformed dates", () => {
    for (const v of ["2000-02-30", "05/12/2000", "", "1800-01-01"]) expect(isOldEnough(v, today)).toBe(false);
  });
});

describe("forms", () => {
  it("reports one message per bad field", () => {
    const { errors } = validate(signUpSchema, { email: "x", password: "123", confirmAdult: false });
    expect(Object.keys(errors!).sort()).toEqual(["confirmAdult", "email", "password"]);
  });
  it("accepts names with Yoruba tone marks", () => {
    expect(validate(profileSchema, { displayName: "Adéọlá Ọ̀ṣun", bio: "", avatar: DEFAULT_AVATAR }).errors).toBeUndefined();
  });
  it("rejects markup in names and unknown avatar values", () => {
    const { errors } = validate(profileSchema, { displayName: "<script>", bio: "", avatar: { ...DEFAULT_AVATAR, outfit: "red" } });
    expect(errors).toHaveProperty("displayName");
    expect(errors).toHaveProperty("avatar");
  });
});

describe("redirect safety", () => {
  it("keeps local paths", () => expect(safeNextPath("/settings")).toBe("/settings"));
  it("rejects external destinations", () => {
    for (const v of ["https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test", null]) expect(safeNextPath(v)).toBe("/dashboard");
  });
});

describe("registration and login input", () => {
  it("accepts a good registration and trims the email", () => {
    expect(validate(signUpSchema, { email: " a@example.com ", password: "long-enough", confirmAdult: true }).data?.email).toBe("a@example.com");
  });
  it("requires a password to sign in", () => expect(validate(signInSchema, { email: "a@example.com", password: "" }).errors).toHaveProperty("password"));
});

describe("onboarding input", () => {
  const name = (username: string) => validate(identitySchema, { displayName: "Ade", username });
  it("lower-cases usernames", () => expect(name(" Ade_1 ").data?.username).toBe("ade_1"));
  it("refuses short, odd and reserved usernames", () => {
    for (const v of ["ab", "1ade", "ade-b", "a".repeat(21), "Admin", "fuoye", "a/b"]) expect(name(v).errors).toHaveProperty("username");
  });
  it("refuses under-18s", () => expect(validate(basicsSchema, { birthDate: `${new Date().getUTCFullYear() - 10}-01-01`, bio: "" }).errors).toHaveProperty("birthDate"));
  it("needs both acceptances", () => expect(Object.keys(validate(consentSchema, { acceptGuidelines: false, acceptPrivacy: false }).errors!)).toHaveLength(2));
});

describe("access state", () => {
  it("orders sign-in, verification and onboarding", () => {
    expect(accessState(null, true)).toBe("signed-out");
    expect(accessState({ emailVerified: false }, true)).toBe("unverified");
    expect(accessState({ emailVerified: true }, false)).toBe("onboarding");
    expect(accessState({ emailVerified: true }, true)).toBe("ready");
  });
});

// The rules cannot import these constants, so check the copies have not drifted.
describe("security rules agree with the app", () => {
  const rules = readFileSync(new URL("../../../firebase/firestore.rules", import.meta.url), "utf8");
  it("uses the same policy version and username pattern", () => {
    expect(rules).toContain(`'${POLICY_VERSION}'`);
    expect(rules).toContain(`'${USERNAME_PATTERN.source}'`);
  });
  it("reserves the same usernames", () => expect(rules).toContain(`[${RESERVED_USERNAMES.map((n) => `'${n}'`).join(", ")}]`));
  it("allows the same avatar options", () => {
    for (const list of Object.values(AVATAR_OPTIONS)) expect(rules).toContain(`[${list.map((n) => `'${n}'`).join(", ")}]`);
  });
});

describe("avatar choices", () => {
  const check = (avatar: unknown) => validate(profileSchema, { displayName: "Ade", bio: "", avatar });
  it("accepts every listed value", () => {
    for (const [key, list] of Object.entries(AVATAR_OPTIONS)) for (const value of list) expect(check({ ...DEFAULT_AVATAR, [key]: value }).errors).toBeUndefined();
  });
  it("loads avatars saved before outfit style and accessories existed", () => {
    const old: Record<string, string> = { ...DEFAULT_AVATAR };
    delete old.outfitStyle;
    delete old.accessory;
    expect(check(old).data?.avatar).toEqual(DEFAULT_AVATAR);
  });
  it("rejects paths, URLs, unknown keys and non-text values", () => {
    for (const bad of [{ accessory: "../../x.glb" }, { hair: "https://evil.test/a.glb" }, { skin: "#fff" }, { outfit: 5 }, { model: "/models/x.glb" }, { privileged: true }])
      expect(check({ ...DEFAULT_AVATAR, ...bad }).errors).toHaveProperty("avatar");
  });
  it("has a label for every option and none that looks like a path", () => {
    for (const list of Object.values(AVATAR_OPTIONS)) for (const v of list) { expect(AVATAR_LABELS[v]).toBeTruthy(); expect(v).not.toMatch(/[/\\.:]/); }
  });
  it("starts from a listed default", () => {
    for (const [key, list] of Object.entries(AVATAR_OPTIONS)) expect(list as readonly string[]).toContain(DEFAULT_AVATAR[key as keyof typeof DEFAULT_AVATAR]);
  });
});
