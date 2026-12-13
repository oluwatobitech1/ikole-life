import { describe, expect, it } from "vitest";
import { DIRECTORY } from "./directory";
import { ROADS } from "./town";
import { NEIGHBOURHOOD_AREAS, searchStreets, streetAt, STREETS } from "./streets";

describe("street database", () => {
  it("keeps every directory name, placed or not", () => {
    for (const e of DIRECTORY) expect(STREETS.some((s) => s.name.toLowerCase() === e.name.toLowerCase())).toBe(true);
  });
  it("gives every game road exactly one record", () => {
    ROADS.forEach((_, i) => expect(STREETS.filter((s) => s.roadIndex === i)).toHaveLength(1));
  });
  it("never claims a verified place or invents coordinates", () => {
    for (const s of STREETS) {
      expect(s.status).not.toBe("verified");
      expect(s.coordinates).toBeNull();
      if (s.status === "unplaced") { expect(s.geometry).toBeNull(); expect(s.roadIndex).toBeNull(); }
      else expect(s.geometry).not.toBeNull();
    }
  });
  it("has unique ids and connected streets that exist", () => {
    const ids = new Set(STREETS.map((s) => s.id));
    expect(ids.size).toBe(STREETS.length);
    for (const s of STREETS) for (const c of s.connected) expect(ids.has(c)).toBe(true);
  });
  it("has a placeholder centre for each directory neighbourhood", () => {
    expect(NEIGHBOURHOOD_AREAS.map((n) => n.name)).toEqual(["Omodowa", "Usin", "Ilotin", "Oke Iru", "Ikoyi Ikoro", "Idemo", "St. Peters"]);
  });
  it("finds streets by name or neighbourhood, placed ones first", () => {
    expect(searchStreets("ogundana").map((s) => s.name)).toEqual(expect.arrayContaining(["Ogundana Close", "Ogundana Street"]));
    const idemo = searchStreets("idemo");
    expect(idemo.length).toBeGreaterThan(5);
    const firstUnplaced = idemo.findIndex((s) => s.status === "unplaced");
    if (firstUnplaced >= 0) expect(idemo.slice(firstUnplaced).every((s) => s.status === "unplaced")).toBe(true);
  });
  it("knows which street a point on a road belongs to", () => {
    const placed = STREETS.filter((s) => s.geometry && s.kind !== "Main road").slice(0, 10);
    for (const s of placed) {
      const [a, b] = s.geometry!.slice(-2);
      const at = streetAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      expect(at).not.toBeNull();
    }
    expect(streetAt(5000, 5000)).toBeNull();
  });
});
