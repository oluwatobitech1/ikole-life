// Needs the Auth AND Firestore emulators: it runs the real writes against the real rules.
import type { Browser, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clearAccounts } from "../test/emulator";
import { launch, open, register, see, verify } from "./helpers";

let browser: Browser;
let page: Page;
const next = (p: Page) => p.getByRole("button", { name: "Continue" }).click();

beforeAll(async () => {
  await clearAccounts();
  await fetch("http://127.0.0.1:8080/emulator/v1/projects/demo-ikole-life/databases/(default)/documents", { method: "DELETE" }).catch(() => {});
  browser = await launch();
  page = await open(browser, 390);
});
afterAll(async () => { await browser?.close(); });

async function startOnboarding(p: Page, email: string) {
  await register(p, email);
  await verify(p, email);
  await p.waitForURL("**/onboarding");
  await see(p, "Step 1 of 4");
}

describe("onboarding", () => {
  it("walks a new person through all steps", async () => {
    await startOnboarding(page, "ada.test@example.com");
    await page.goto("/dashboard");
    await page.waitForURL("**/onboarding");

    await page.getByLabel("Display name").fill("Adéọlá");
    await page.getByLabel("Username").fill("admin");
    await next(page);
    await see(page, "That username is reserved.");
    await page.getByLabel("Username").fill("Ade_One");
    await next(page);
    await see(page, "Step 2 of 4");

    await page.getByLabel("Date of birth").fill(`${new Date().getUTCFullYear() - 10}-01-01`);
    await next(page);
    await see(page, "Ikole Life is for adults only.");
    await page.getByLabel("Date of birth").fill("1998-03-04");
    await page.getByLabel("Short bio").fill("Hello from a test.");
    await next(page);
    await see(page, "Step 3 of 4");
    await page.getByRole("radio", { name: "Afro" }).check();
    await next(page);
    await see(page, "Step 4 of 4");
    await page.getByRole("button", { name: "Finish" }).click();
    await see(page, "Accept the community guidelines to continue.");
    await page.getByRole("checkbox").nth(0).check();
    await page.getByRole("checkbox").nth(1).check();
    await page.getByRole("button", { name: "Finish" }).click();

    await page.waitForURL("**/dashboard");
    await see(page, "Welcome, Adéọlá");
    await see(page, "@ade_one");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  it("does not repeat onboarding, and saves profile edits", async () => {
    await page.goto("/onboarding");
    await page.waitForURL("**/dashboard");
    // Not "networkidle": Firestore holds a request open.
    await page.goto("/settings");
    await page.getByLabel("Display name").fill("Ade Two");
    await page.getByRole("button", { name: "Save profile" }).click();
    await see(page, "Profile saved.");
    await page.reload();
    await page.getByLabel("Display name").waitFor();
    expect(await page.getByLabel("Display name").inputValue()).toBe("Ade Two");
  });
  it("refuses a username someone else has", async () => {
    const other = await open(browser);
    await startOnboarding(other, "bayo.test@example.com");
    await other.getByLabel("Display name").fill("Bayo");
    await other.getByLabel("Username").fill("ade_one");
    await next(other);
    await see(other, "That username is taken.");
  });
});
