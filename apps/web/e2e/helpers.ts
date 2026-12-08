import { chromium, type Browser, type Page } from "playwright";
import { expect } from "vitest";
import { emailedCode } from "../test/emulator";

export const BASE = "http://localhost:3000";
export const PASSWORD = "local-test-only-123";
export const launch = () => chromium.launch();

export async function open(browser: Browser, width = 1280): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, baseURL: BASE })).newPage();
  page.setDefaultTimeout(30_000);
  return page;
}

export async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

export async function register(page: Page, email: string) {
  await visit(page, "/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: "I am 18 or older." }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/verify-email");
}

/** Open the link from the verification email, as a person would. */
export async function verify(page: Page, email: string) {
  const mail = await emailedCode(email, "VERIFY_EMAIL");
  expect(mail).toBeDefined();
  expect((await fetch(mail!.oobLink)).ok).toBe(true);
  await page.getByRole("button", { name: "I have verified my email" }).click();
}

export const see = (page: Page, text: string) => page.getByText(text).first().waitFor();
