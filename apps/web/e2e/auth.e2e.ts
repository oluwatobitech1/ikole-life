// Needs the Auth emulator only.
import type { Browser, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountId, clearAccounts, disableAccount } from "../test/emulator";
import { launch, open, PASSWORD, register, see, visit } from "./helpers";

let browser: Browser;
let page: Page;
const errors: string[] = [];
const EMAIL = "ada.test@example.com";

beforeAll(async () => {
  await clearAccounts();
  browser = await launch();
  page = await open(browser);
  page.on("pageerror", (e) => errors.push(e.message));
});
afterAll(async () => { await browser?.close(); });

describe("access restrictions and sessions", () => {
  it("sends signed-out visitors to sign in", async () => {
    for (const path of ["/dashboard", "/settings", "/onboarding", "/verify-email"]) {
      await page.goto(path);
      await page.waitForURL(`**/sign-in?next=${encodeURIComponent(path)}`);
    }
  });
  it("does not offer Google sign-in unless it is switched on", async () => {
    await visit(page, "/sign-in");
    expect(await page.getByRole("button", { name: "Continue with Google" }).count()).toBe(0);
  });
  it("validates registration", async () => {
    await visit(page, "/sign-up");
    await page.getByRole("button", { name: "Create account" }).click();
    await see(page, "Confirm that you are 18 or older.");
    expect(await page.locator("[aria-invalid=true]").count()).toBe(3);
  });
  it("keeps an unverified account on the verification page", async () => {
    await register(page, EMAIL);
    for (const path of ["/dashboard", "/settings", "/onboarding"]) {
      await page.goto(path);
      await page.waitForURL("**/verify-email");
    }
    await page.getByRole("button", { name: "I have verified my email" }).click();
    await see(page, "We can't see the verification yet.");
  });
  it("keeps the session after a reload, and ends it on sign out", async () => {
    await page.reload();
    await see(page, EMAIL);
    await visit(page, "/verify-email");
    await page.getByRole("button", { name: "Wrong address? Sign out" }).click();
    await page.waitForURL("**/sign-in**");
  });
  it("shows safe errors, then signs in", async () => {
    await visit(page, "/sign-in?next=//evil.test");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await see(page, "The email or password is incorrect.");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/verify-email");
  });
  it("signs out an account that has been disabled, and says why on retry", async () => {
    await disableAccount(await accountId(EMAIL));
    await page.reload();
    await page.waitForURL("**/sign-in**");
    await see(page, "Your session has ended. Sign in again.");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await see(page, "This account has been disabled.");
  });
});

describe("password reset", () => {
  it("answers the same for known and unknown emails", async () => {
    for (const email of [EMAIL, "nobody@example.com"]) {
      await visit(page, "/forgot-password");
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Send reset link" }).click();
      await see(page, "If that email has an account");
    }
    expect(errors).toEqual([]);
  });
});
