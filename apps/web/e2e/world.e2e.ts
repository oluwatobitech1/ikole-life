// Needs the Auth AND Firestore emulators (see onboarding.e2e.ts), built with NEXT_PUBLIC_USE_EMULATORS=true.
import type { Browser, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clearAccounts } from "../test/emulator";
import { launch, open, register, see, verify } from "./helpers";

let browser: Browser;
let page: Page;
type W = { x: number; z: number; yaw: number; mode: string; room: string | null; dancing: boolean; done: { walk: boolean; look: boolean; run: boolean }; move: number; run: number; calls: number; triangles: number };
const worldOf = (p: Page) => p.evaluate(() => (window as unknown as { __world?: W }).__world);
const pos = () => worldOf(page);
const hold = async (key: string, ms: number) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
const requested: string[] = [];

async function signUpAndEnter(p: Page, email: string) {
  await register(p, email);
  await verify(p, email);
  await p.waitForURL("**/onboarding");
  await p.getByLabel("Display name").fill("Walker");
  await p.getByLabel("Username").fill("walker_" + Math.random().toString(36).slice(2, 7));
  await p.getByRole("button", { name: "Continue" }).click();
  await see(p, "Step 2 of 4");
  await p.getByLabel("Date of birth").fill("1990-01-01");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("checkbox").nth(0).check();
  await p.getByRole("checkbox").nth(1).check();
  await p.getByRole("button", { name: "Finish" }).click();
  await p.waitForURL("**/dashboard");
}

beforeAll(async () => {
  await clearAccounts();
  browser = await launch();
  page = await open(browser, 1280);
  page.on("request", (r) => requested.push(r.url()));
  await signUpAndEnter(page, "walker.test@example.com");
});
afterAll(async () => { await browser?.close(); });

describe("the world", () => {
  it("downloads no 3D code until entering", async () => {
    const before = requested.length;
    await page.goto("/world");
    await see(page, "Enter the world");
    expect(requested.some((u) => u.includes("starter-kit.glb"))).toBe(false);
    expect(requested.slice(before).some((u) => /three/i.test(u))).toBe(false);
  });
  it("loads, shows the start menu, then lets the player walk", async () => {
    await page.getByRole("button", { name: "Enter the world" }).click();
    await page.getByRole("button", { name: "Start walking" }).click();
    await page.waitForFunction(() => (window as unknown as { __world?: unknown }).__world !== undefined);
    const start = (await pos())!;
    expect(start.z).toBeCloseTo(33, 0);
    await hold("KeyW", 1200);
    expect((await pos())!.z).toBeLessThan(start.z - 2);
    const { calls, triangles } = (await pos())!;
    console.log(`PERF draw calls ${calls}, triangles ${triangles}`);
    // One draw call per kind of building, plus roads, labels, cars and the townspeople close by.
    expect(calls).toBeLessThan(450);
  });
  it("runs along the road without leaving the town", async () => {
    await page.keyboard.down("KeyW");
    await page.keyboard.down("ShiftLeft");
    await page.waitForTimeout(4000);
    await page.keyboard.up("ShiftLeft");
    await page.keyboard.up("KeyW");
    const p = (await pos())!;
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
    expect(p.x).toBeGreaterThan(-420);
    expect(p.x).toBeLessThan(520);
    await page.screenshot({ path: process.env.SHOTS + "/world-street.png" });
  });
  it("goes into a house, sits down, dances and comes out again", async () => {
    const teleport = (x: number, z: number) => page.evaluate(([a, b]) => (window as unknown as { __tp: (x: number, z: number) => void }).__tp(a, b), [x, z]);
    const door = await page.evaluate(() => (window as unknown as { __doors: { x: number; z: number; room: string }[] }).__doors.find((d) => d.room === "house")!);
    await teleport(door.x, door.z);
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { room: string | null } }).__world.room === "house");
    await teleport(3000.6, 1.9); // beside the sofa
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { mode: string } }).__world.mode === "sit");
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { mode: string } }).__world.mode === "walk");
    await page.keyboard.press("KeyG");
    await page.waitForFunction(() => (window as unknown as { __world: { dancing: boolean } }).__world.dancing === true);
    await page.screenshot({ path: process.env.SHOTS + "/world-room.png" });
    await page.keyboard.press("KeyG");
    await teleport(3000, 2.9); // by the door inside
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { room: string | null } }).__world.room === null);
  });
  it("gets into a parked car, drives it and gets out", async () => {
    const car = await page.evaluate(() => { const c = (window as unknown as { __cars: { x: number; z: number }[] }).__cars[0]; return { x: c.x, z: c.z }; });
    await page.evaluate(([x, z]) => (window as unknown as { __tp: (x: number, z: number) => void }).__tp(x, z), [car.x + 2.5, car.z]);
    await page.waitForTimeout(2500);
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { mode: string } }).__world.mode === "drive");
    const before = (await pos())!;
    await hold("KeyW", 2500);
    const after = (await pos())!;
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(4);
    await page.screenshot({ path: process.env.SHOTS + "/world-car.png" });
    await page.waitForFunction(() => Math.abs((window as unknown as { __cars: { speed: number }[] }).__cars[0].speed) < 3, undefined, { timeout: 15000 });
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => (window as unknown as { __world: { mode: string } }).__world.mode === "walk");
  });
  it("opens the menu with Escape and stops moving", async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Controls and settings" }).waitFor();
    const before = (await pos())!;
    await page.keyboard.down("KeyS");
    await page.waitForTimeout(500);
    await page.keyboard.up("KeyS");
    expect((await pos())!.z).toBeCloseTo(before.z, 1);
    await page.getByRole("button", { name: "Leave the world" }).click();
    await see(page, "Enter the world");
  });
});

describe("failure and fallback", () => {
  it("offers a retry when the model download fails", async () => {
    let fail = true;
    await page.route("**/starter-kit.glb", (r) => (fail ? r.abort() : r.continue()));
    await page.getByRole("button", { name: "Enter the world" }).click();
    await see(page, "The area didn't load");
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    // The help panel only shows on a first visit, so wait for the scene itself.
    await page.getByRole("button", { name: "Menu" }).waitFor();
    await page.waitForFunction(() => (window as unknown as { __world?: unknown }).__world !== undefined);
    await page.getByRole("button", { name: "Leave" , exact: true }).click();
  });
  it("explains when WebGL is missing", async () => {
    const p = await open(browser);
    await p.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await signUpAndEnter(p, "nogl.test@example.com");
    await p.goto("/world");
    await see(p, "This browser or device can't show 3D graphics");
    expect(await p.getByRole("button", { name: "Enter the world" }).count()).toBe(0);
    await p.close();
  });
});

describe("controls", () => {
  it("walks the first-time tutorial and can replay it from the menu", async () => {
    await page.goto("/world");
    await page.evaluate(() => localStorage.removeItem("ikole:tutorial"));
    await page.getByRole("button", { name: "Enter the world" }).click();
    await page.getByRole("button", { name: "Menu" }).waitFor();
    await page.waitForFunction(() => (window as unknown as { __world?: unknown }).__world !== undefined);
    await see(page, "Walk: hold W A S D");
    await hold("KeyW", 600);
    await see(page, "Look around: drag with the mouse");
    const y0 = (await worldOf(page))!.yaw;
    await hold("KeyE", 500);
    expect(Math.abs((await worldOf(page))!.yaw - y0)).toBeGreaterThan(0.3);
    await see(page, "Run: hold Shift");
    await page.keyboard.down("KeyS");
    await page.keyboard.down("ShiftLeft");
    await page.waitForTimeout(700);
    await page.keyboard.up("ShiftLeft");
    await page.keyboard.up("KeyS");
    await see(page, "That's it");
    await page.getByRole("button", { name: "Done" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Enter the world" }).click();
    await page.getByRole("button", { name: "Menu" }).waitFor();
    expect(await page.getByText("Walk: hold W A S D").count()).toBe(0);
    await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("button", { name: "Show the tutorial again" }).click();
    await see(page, "Walk: hold W A S D");
  });
  it("blends into movement, turns with the mouse, and recentres with R", async () => {
    const w = async () => (await worldOf(page))!;
    expect((await w()).move).toBeLessThan(0.05);
    await page.keyboard.down("KeyA");
    await page.waitForTimeout(150);
    const mid = (await w()).move;
    expect(mid).toBeGreaterThan(0.02);
    expect(mid).toBeLessThan(0.98);
    // Software rendering in CI is slow, so wait for the blend instead of guessing a time.
    await page.waitForFunction(() => ((window as unknown as { __world: W }).__world.move) > 0.9, null, { timeout: 5000 });
    await page.keyboard.up("KeyA");
    await page.waitForFunction(() => ((window as unknown as { __world: W }).__world.move) < 0.1, null, { timeout: 5000 });
    const y0 = (await w()).yaw;
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(760, 400, { steps: 8 });
    await page.mouse.up();
    expect(Math.abs((await w()).yaw - y0)).toBeGreaterThan(0.2);
    await page.keyboard.press("KeyR");
    await page.waitForTimeout(1500);
    await hold("KeyW", 400);
    const before = await w();
    await page.waitForTimeout(100);
    expect(Math.abs(before.yaw)).toBeLessThan(7);
  });
  it("saves camera settings and uses them next time", async () => {
    await page.keyboard.press("Escape");
    const dialog = page.getByRole("dialog", { name: "Controls and settings" });
    await dialog.waitFor();
    await dialog.getByLabel("Invert up and down looking").check();
    await dialog.getByLabel("Walking pad on the right (left-handed)").check();
    await dialog.getByLabel(/Camera turn speed/).fill("1.5");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ikole:controls") ?? "{}"));
    expect(saved).toMatchObject({ invertY: true, padSide: "right", sensitivity: 1.5 });
    await page.reload();
    await page.getByRole("button", { name: "Enter the world" }).click();
    await page.getByRole("button", { name: "Menu" }).click();
    expect(await page.getByLabel("Invert up and down looking").isChecked()).toBe(true);
    await page.getByRole("button", { name: "Back to the world" }).click();
    await page.getByRole("button", { name: "Leave", exact: true }).click();
  });
  it("works by touch on a small phone without scrolling the page", async () => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, baseURL: "http://localhost:3000", hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const phone = await ctx.newPage();
    phone.setDefaultTimeout(30_000);
    await signUpAndEnter(phone, "touch.test@example.com");
    await phone.goto("/world");
    await phone.getByRole("button", { name: "Enter the world" }).click();
    await phone.getByRole("button", { name: "Start walking" }).click();
    await phone.getByTestId("joystick").waitFor();
    await see(phone, "Walk: drag the round pad");
    const noOverflow = () => phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    expect(await noOverflow()).toBe(true);
    // The pad, tutorial card and top bar must not overlap each other.
    const box = async (sel: string) => (await phone.locator(sel).first().boundingBox())!;
    const pad = await box('[data-testid="joystick"]');
    const card = await box('[role="status"]');
    expect(card.y + card.height).toBeLessThanOrEqual(pad.y + 1);
    await phone.screenshot({ path: process.env.SHOTS + "/world-320.png" });
    const cdp = await ctx.newCDPSession(phone);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2;
    const z0 = (await worldOf(phone))!.z;
    const scroll0 = await phone.evaluate(() => scrollY);
    await touch("touchStart", cx, cy);
    await touch("touchMove", cx, cy - 30);
    await phone.waitForTimeout(900);
    await touch("touchEnd", cx, cy);
    expect((await worldOf(phone))!.z).toBeLessThan(z0 - 0.5);
    const y0 = (await worldOf(phone))!.yaw;
    await touch("touchStart", 250, 200);
    for (let k = 1; k <= 8; k++) await touch("touchMove", 250 - k * 15, 200 + k * 10);
    await touch("touchEnd", 130, 280);
    expect(Math.abs((await worldOf(phone))!.yaw - y0)).toBeGreaterThan(0.1);
    expect(await phone.evaluate(() => scrollY)).toBe(scroll0);
    expect(await noOverflow()).toBe(true);
    await phone.locator("#world-root").getByRole("button", { name: "Menu" }).click();
    const dlg = phone.getByRole("dialog");
    await dlg.waitFor();
    const d = (await dlg.boundingBox())!;
    expect(d.y).toBeGreaterThanOrEqual(0);
    await phone.screenshot({ path: process.env.SHOTS + "/menu-320.png" });
    await ctx.close();
  });
});
