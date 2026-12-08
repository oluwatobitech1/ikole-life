// The app's own auth functions against the Firebase Auth emulator.
import { applyActionCode, confirmPasswordReset } from "firebase/auth";
import { beforeEach, describe, expect, it } from "vitest";
import { checkSession, logIn, logOut, register, removeAccount, requestPasswordReset, tokenVerified } from "../src/lib/auth-actions";
import { errorCode, errorMessage } from "../src/lib/errors";
import { firebase } from "../src/lib/firebase";
import { accountId, clearAccounts, deleteAccount, disableAccount, emailedCode } from "./emulator";

const EMAIL = "ada.test@example.com";
const PASSWORD = "local-test-only-123";
const { auth } = firebase();
const failsWith = async (work: Promise<unknown>) => work.then(() => "succeeded", errorCode);

beforeEach(async () => { await logOut(); await clearAccounts(); });

describe("registration", () => {
  it("creates an unverified account and sends a verification email", async () => {
    const { user, emailSent } = await register(EMAIL, PASSWORD);
    expect(emailSent).toBe(true);
    expect(user.emailVerified).toBe(false);
    expect(auth.currentUser?.uid).toBe(user.uid);
    expect(await emailedCode(EMAIL, "VERIFY_EMAIL")).toBeDefined();
  });
  it("refuses a duplicate email and a weak password with clear messages", async () => {
    await register(EMAIL, PASSWORD);
    await logOut();
    expect(await failsWith(register(EMAIL, PASSWORD))).toBe("auth/email-already-in-use");
    expect(await failsWith(register("bayo.test@example.com", "123"))).toBe("auth/weak-password");
  });
  it("picks up verification and refreshes the token the rules read", async () => {
    const { user } = await register(EMAIL, PASSWORD);
    expect((await user.getIdTokenResult()).claims.email_verified).toBe(false);
    await applyActionCode(auth, (await emailedCode(EMAIL, "VERIFY_EMAIL"))!.oobCode);
    expect(await tokenVerified(user)).toBe(false);
    expect(await checkSession(user)).toEqual({ ended: null, reached: true });
    expect(user.emailVerified).toBe(true);
    // The token is still the old one until tokenVerified replaces it.
    expect((await user.getIdTokenResult()).claims.email_verified).toBe(false);
    expect(await tokenVerified(user)).toBe(true);
    expect((await user.getIdTokenResult()).claims.email_verified).toBe(true);
  });
});

describe("login and sign out", () => {
  beforeEach(async () => { await register(EMAIL, PASSWORD); await logOut(); });
  it("signs in and out", async () => {
    await logIn(EMAIL, PASSWORD);
    expect(auth.currentUser?.email).toBe(EMAIL);
    await logOut();
    expect(auth.currentUser).toBeNull();
  });
  it("gives the same message for a wrong password and an unknown email", async () => {
    const wrong = await logIn(EMAIL, "not-the-password").catch(errorMessage);
    const unknown = await logIn("nobody@example.com", PASSWORD).catch(errorMessage);
    expect(wrong).toBe("The email or password is incorrect.");
    expect(unknown).toBe(wrong);
  });
});

describe("password reset", () => {
  it("replaces the password through the emailed code", async () => {
    await register(EMAIL, PASSWORD);
    await logOut();
    await requestPasswordReset(EMAIL);
    await confirmPasswordReset(auth, (await emailedCode(EMAIL, "PASSWORD_RESET"))!.oobCode, "a-new-password-456");
    expect(await failsWith(logIn(EMAIL, PASSWORD))).not.toBe("succeeded");
    await logIn(EMAIL, "a-new-password-456");
  });
  it("answers the same for an unknown email and sends nothing", async () => {
    await expect(requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();
    expect(await emailedCode("nobody@example.com", "PASSWORD_RESET")).toBeUndefined();
  });
});

describe("disabled and deleted accounts", () => {
  it("ends the session of a disabled account and refuses sign-in", async () => {
    const { user } = await register(EMAIL, PASSWORD);
    await disableAccount(user.uid);
    expect(await checkSession(user)).toEqual({ ended: "auth/user-disabled" });
    expect(auth.currentUser).toBeNull();
    expect(await failsWith(logIn(EMAIL, PASSWORD))).toBe("auth/user-disabled");
  });
  it("ends the session of an account deleted elsewhere", async () => {
    const { user } = await register(EMAIL, PASSWORD);
    await deleteAccount(await accountId(EMAIL));
    expect((await checkSession(user)).ended).not.toBeNull();
    expect(auth.currentUser).toBeNull();
  });
  it("lets a person delete their own new account", async () => {
    const { user } = await register(EMAIL, PASSWORD);
    await removeAccount(user);
    expect(auth.currentUser).toBeNull();
    expect(await failsWith(logIn(EMAIL, PASSWORD))).not.toBe("succeeded");
  });
});
