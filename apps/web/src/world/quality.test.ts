import { describe, expect, it } from "vitest";
import { detectQuality, lower } from "./quality";

describe("quality detection", () => {
  it("is low on weak or data-saving devices", () => {
    expect(detectQuality({ touch: false, memoryGb: 2 })).toBe("low");
    expect(detectQuality({ touch: false, saveData: true, memoryGb: 16, cores: 16 })).toBe("low");
    expect(detectQuality({ touch: true, memoryGb: 3, cores: 8 })).toBe("low");
  });
  it("never starts a phone on high", () => expect(detectQuality({ touch: true, memoryGb: 8, cores: 8 })).toBe("medium"));
  it("uses high only on a strong computer", () => expect(detectQuality({ touch: false, memoryGb: 8, cores: 8 })).toBe("high"));
  it("copes with browsers that report nothing", () => expect(detectQuality({ touch: true })).toBe("medium"));
  it("steps down one level and stops at low", () => expect([lower("high"), lower("medium"), lower("low")]).toEqual(["medium", "low", "low"]));
});
