import { describe, expect, it } from "vitest";
import { DIRECTORY, NEIGHBOURHOODS, searchDirectory, streetKind } from "./directory";

describe("directory", () => {
  it("has the seven neighbourhoods from the source document", () => {
    expect(NEIGHBOURHOODS.map((n) => n.name)).toEqual(["Omodowa", "Usin", "Ilotin", "Oke Iru", "Ikoyi Ikoro", "Idemo", "St. Peters"]);
  });
  it("merges a name listed in several neighbourhoods", () => {
    const abebi = DIRECTORY.filter((e) => e.name === "Abebi Road");
    expect(abebi).toHaveLength(1);
    expect(abebi[0].neighbourhoods.map((n) => n.name)).toEqual(["Omodowa", "Usin", "Ilotin"]);
  });
  it("reads the kind from the name", () => {
    expect(streetKind("Ogundana Close")).toBe("Close");
    expect(streetKind("Waterworks Road (Eti Oni)")).toBe("Road");
    expect(streetKind("Ijemo")).toBe("Named place");
  });
  it("searches by text and neighbourhood", () => {
    expect(searchDirectory("ogundana").map((e) => e.name)).toEqual(["Ogundana Close", "Ogundana Street"]);
    expect(searchDirectory("", "usin")).toHaveLength(7);
    expect(searchDirectory("zzz")).toEqual([]);
  });
});
