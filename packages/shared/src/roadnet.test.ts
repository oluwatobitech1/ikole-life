import { describe, expect, it } from "vitest";
import { CYCLE, DESTINATIONS, JUNCTIONS, NETWORK_NODES, findRoute, lightState, nearestNode, progressAlong } from "./roadnet";
import { SPAWN } from "./world";

describe("road network", () => {
  it("joins the roads into one network with junctions", () => {
    expect(NETWORK_NODES.length).toBeGreaterThan(40);
    expect(JUNCTIONS.length).toBeGreaterThan(3);
  });
  it("finds a route from the start to each of the main places that sit on the network", () => {
    const reachable = DESTINATIONS.filter((d) => d.major).map((d) => findRoute(SPAWN, d)).filter((r) => r !== null);
    expect(reachable.length).toBeGreaterThan(0);
    for (const r of reachable) expect(r!.length).toBeGreaterThan(0);
  });
  it("reports progress along a route", () => {
    const r = DESTINATIONS.map((d) => findRoute(SPAWN, d)).find((x) => x !== null)!;
    const start = progressAlong(r.points, SPAWN.x, SPAWN.z);
    expect(start.remaining).toBeCloseTo(r.length, 0);
    const end = r.points[r.points.length - 1];
    expect(progressAlong(r.points, end[0], end[1]).remaining).toBeLessThan(1);
    const n = nearestNode(SPAWN.x, SPAWN.z);
    expect(Math.hypot(n.x - SPAWN.x, n.z - SPAWN.z)).toBeLessThan(200);
  });
});

describe("traffic lights", () => {
  it("are never green in both directions, and each direction gets a turn", () => {
    const seen = [0, 0];
    for (let t = 0; t < CYCLE * 4; t += 0.5) {
      const a = lightState(3, 0, t), b = lightState(3, 1, t);
      expect(a === "green" && b === "green").toBe(false);
      if (a === "green") seen[0]++;
      if (b === "green") seen[1]++;
    }
    expect(seen[0]).toBeGreaterThan(0);
    expect(seen[1]).toBeGreaterThan(0);
  });
  it("goes green, then yellow, then red", () => {
    const order: string[] = [];
    for (let t = 0; t < CYCLE; t += 0.5) { const s = lightState(0, 0, t); if (order[order.length - 1] !== s) order.push(s); }
    expect(order).toEqual(["green", "yellow", "red"]);
  });
});
