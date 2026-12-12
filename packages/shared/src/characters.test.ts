import { describe, expect, it } from "vitest";
import { CHARACTERS, DEFAULT_CHARACTER, characterById } from "./characters";

describe("characters", () => {
  it("offers both builds, with unique ids", () => {
    expect(new Set(CHARACTERS.map((c) => c.build))).toEqual(new Set(["male", "female"]));
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length);
  });
  it("falls back to the default for an unknown or missing id", () => {
    expect(characterById("nobody")).toBe(DEFAULT_CHARACTER);
    expect(characterById(null)).toBe(DEFAULT_CHARACTER);
    expect(characterById("mei").name).toBe("Mei");
  });
});
