import { describe, expect, it } from "vitest";
import { clearDistance, toWorld } from "./camera";

describe("camera helpers", () => {
  it("walks north when pressing forward from the start", () => expect(toWorld(0, 1, 0).z).toBeCloseTo(-1));
  it("turns with the camera", () => {
    expect(toWorld(0, 1, Math.PI / 2).x).toBeCloseTo(-1);
    expect(toWorld(1, 0, 0).x).toBeCloseTo(1);
  });
  it("pulls in before a wall and not in the open", () => {
    const walls = [{ x: 0, z: 5, halfW: 3, halfD: 1 }];
    expect(clearDistance(0, 0, 0, 1, 8, walls)).toBeLessThan(3.8);
    expect(clearDistance(0, 0, 0, -1, 8, walls)).toBe(8);
  });
});
