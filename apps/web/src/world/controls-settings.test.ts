import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS, damp, dancePose, IDLE, parseControls, pose, SITTING, turnBetween, updateBlend } from "./controls-settings";

describe("control settings", () => {
  it("falls back to defaults for missing, wrong or hostile input", () => {
    for (const raw of [null, undefined, "x", 5, [], { sensitivity: "high", invertY: "yes", padSide: "middle", steadyCamera: 0 }])
      expect(parseControls(raw)).toEqual(DEFAULT_CONTROLS);
  });
  it("keeps valid values and clamps sensitivity", () => {
    expect(parseControls({ sensitivity: 1.5, invertY: true, steadyCamera: false, padSide: "right" })).toEqual({ sensitivity: 1.5, invertY: true, steadyCamera: false, padSide: "right" });
    expect(parseControls({ sensitivity: 99 }).sensitivity).toBe(2);
    expect(parseControls({ sensitivity: -3 }).sensitivity).toBe(0.4);
    expect(parseControls({ sensitivity: NaN }).sensitivity).toBe(1);
  });
});

describe("easing", () => {
  it("covers the same fraction of the gap per second at any frame rate", () => {
    let a = 0, b = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 5, 1 / 60);
    for (let i = 0; i < 20; i++) b = damp(b, 1, 5, 1 / 20);
    expect(a).toBeCloseTo(b, 6);
  });
  it("never overshoots, even on a very long frame", () => expect(damp(0, 1, 50, 10)).toBeLessThanOrEqual(1));
  it("turns the short way round", () => {
    expect(turnBetween(3, -3)).toBeCloseTo(2 * Math.PI - 6, 5);
    expect(turnBetween(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });
});

describe("animation blending", () => {
  const run = (speed: number, seconds: number, from = IDLE) => {
    let b = from;
    for (let t = 0; t < seconds; t += 1 / 60) b = updateBlend(b, speed, 3.6, 1 / 60);
    return b;
  };
  it("stays idle when still, with only a slight breath", () => {
    const p = pose(IDLE, 1.2, 0.8);
    for (const v of [p.leg, p.arm, p.bob, p.lean]) expect(Math.abs(v)).toBe(0);
    expect(Math.abs(p.breathe)).toBeLessThan(0.013);
  });
  it("blends into walking, then running, without jumping", () => {
    const first = updateBlend(IDLE, 3.6, 3.6, 1 / 60);
    expect(first.move).toBeGreaterThan(0);
    expect(first.move).toBeLessThan(0.3);
    const walking = run(3.6, 1);
    expect(walking.move).toBeGreaterThan(0.99);
    expect(walking.run).toBeLessThan(0.01);
    expect(run(6.2, 1.5, walking).run).toBeGreaterThan(0.95);
  });
  it("settles back to idle after stopping", () => {
    const stopped = run(0, 1.5, run(6.2, 1.5));
    expect(stopped.move).toBeLessThan(0.01);
    expect(stopped.run).toBeLessThan(0.02);
  });
  it("swings arms against legs and leans only when running", () => {
    const walk = pose({ move: 1, run: 0 }, Math.PI / 2, 0);
    expect(walk.leg * walk.arm).toBeLessThan(0);
    expect(walk.lean).toBe(0);
    expect(pose({ move: 1, run: 1 }, 0, 0).lean).toBeGreaterThan(0);
  });
});

describe("sitting and dancing", () => {
  it("sits with the hips lowered, thighs forward and shins down", () => {
    expect(SITTING.bodyY).toBeLessThan(-0.2);
    expect(SITTING.legs[0] + SITTING.shins[0]).toBeCloseTo(0, 1);
  });
  it("dances with arms raised, moving, and never goes out of range", () => {
    const seen = new Set<number>();
    for (let t = 0; t < 20; t += 0.05) {
      const d = dancePose(t);
      for (const v of [...d.legs, ...d.shins, ...d.arms, d.spread, d.elbow, d.bodyY, d.lean, d.twist, d.sway]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.max(...d.arms)).toBeLessThan(-1.5);
      expect(Math.min(...d.shins)).toBeGreaterThanOrEqual(0);
      expect(Math.abs(d.twist)).toBeLessThan(0.5);
      seen.add(Math.round(d.legs[0] * 100));
    }
    expect(seen.size).toBeGreaterThan(10);
  });
});
