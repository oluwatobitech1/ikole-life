import { describe, expect, it } from "vitest";
import { errorMessage } from "./errors";

describe("errorMessage", () => {
  it("does not reveal whether an email is registered at sign-in", () => {
    expect(errorMessage({ code: "auth/user-not-found" })).toBe(errorMessage({ code: "auth/wrong-password" }));
  });
  it("never shows raw internal errors", () => {
    expect(errorMessage(new Error("stack details"))).toBe("Something went wrong. Please try again.");
  });
});
