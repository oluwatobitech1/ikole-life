import { z } from "zod";
export * from "./model";
export * from "./world";
export * from "./vehicles";

export const MIN_AGE = 18;
/** Which draft of the guidelines and privacy notice was accepted. Must match firestore.rules. */
export const POLICY_VERSION = "2026-12-draft";
export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,19}$/;
/** Names that could pass for staff or an institution. Must match firestore.rules. */
export const RESERVED_USERNAMES = ["admin", "administrator", "moderator", "mod", "staff", "support", "help", "official", "system", "root", "security", "ikole", "ikolelife", "fuoye"];

/**
 * Every avatar choice is picked from these fixed lists. Nothing here is a file path or a URL:
 * the app maps each value to its own built-in shapes. Keep in step with firebase/firestore.rules.
 */
export const AVATAR_OPTIONS = {
  skin: ["#e0b48a", "#c68642", "#8d5524", "#6f4320", "#563218", "#3d2314"],
  hair: ["short", "afro", "braids", "wrap", "bald"],
  hairColor: ["#17120f", "#4a2c1a", "#8a8a8a", "#d9c28a"],
  outfit: ["#26347a", "#2f6b4f", "#a8432a", "#d99a2b", "#6b3f8c", "#222831"],
  outfitStyle: ["tee", "tunic"],
  accessory: ["none", "glasses", "cap", "scarf"],
} as const;

export type Avatar = { [K in keyof typeof AVATAR_OPTIONS]: (typeof AVATAR_OPTIONS)[K][number] };

export const DEFAULT_AVATAR: Avatar = { skin: "#6f4320", hair: "short", hairColor: "#17120f", outfit: "#26347a", outfitStyle: "tee", accessory: "none" };

export const AVATAR_LABELS: Record<string, string> = {
  "#e0b48a": "Tone 1", "#c68642": "Tone 2", "#8d5524": "Tone 3", "#6f4320": "Tone 4", "#563218": "Tone 5", "#3d2314": "Tone 6",
  "#17120f": "Black", "#4a2c1a": "Brown", "#8a8a8a": "Grey", "#d9c28a": "Blonde",
  "#26347a": "Indigo", "#2f6b4f": "Leaf green", "#a8432a": "Laterite red", "#d99a2b": "Harvest gold", "#6b3f8c": "Purple", "#222831": "Charcoal",
  short: "Short", afro: "Afro", braids: "Braids", wrap: "Head wrap", bald: "Shaved",
  tee: "T-shirt", tunic: "Long tunic",
  none: "None", glasses: "Glasses", cap: "Cap", scarf: "Scarf",
};

/** True when someone born on `birthDate` (YYYY-MM-DD) is at least MIN_AGE on `today` (UTC). */
export function isOldEnough(birthDate: string, today: Date = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const born = new Date(Date.UTC(y, m - 1, d));
  if (born.getUTCFullYear() !== y || born.getUTCMonth() !== m - 1 || born.getUTCDate() !== d || y < 1900) return false;
  // Date.UTC rolls 29 February over to 1 March in non-leap years, which is what we want.
  return Date.UTC(y + MIN_AGE, m - 1, d) <= today.getTime();
}

const email = z.string().trim().min(1, "Enter your email address.").pipe(z.email("Enter an email address like name@example.com."));
const displayName = z.string().trim()
  .min(2, "Use at least 2 characters.")
  .max(30, "Use 30 characters or fewer.")
  .regex(/^[\p{L}\p{M}\p{N} ._'-]+$/u, "Use letters, numbers, spaces and . _ ' - only.");
const birthDate = z.string().min(1, "Enter your date of birth.")
  .refine((v) => isOldEnough(v), `You must be ${MIN_AGE} or older to join.`);
const username = z.string().trim().toLowerCase()
  .regex(USERNAME_PATTERN, "Use 3 to 20 letters, numbers or _, starting with a letter.")
  .refine((v) => !RESERVED_USERNAMES.includes(v), "That username is reserved.");
const accepted = (message: string) => z.literal(true, { error: message });

export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password.") });
export const resetSchema = z.object({ email });
export const signUpSchema = z.object({
  email,
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer."),
  confirmAdult: accepted(`Confirm that you are ${MIN_AGE} or older.`),
});

/** Onboarding steps, in order. */
export const identitySchema = z.object({ displayName, username });
export const basicsSchema = z.object({
  birthDate,
  bio: z.string().trim().max(160, "Use 160 characters or fewer."),
});
export const consentSchema = z.object({
  acceptGuidelines: accepted("Accept the community guidelines to continue."),
  acceptPrivacy: accepted("Accept the privacy notice and terms to continue."),
});

export const profileSchema = z.object({
  displayName,
  bio: z.string().trim().max(160, "Use 160 characters or fewer."),
  // Strict: an unknown key is an error, not silently dropped. The last two have defaults so
  // profiles saved before they existed still load.
  avatar: z.strictObject({
    skin: z.enum(AVATAR_OPTIONS.skin),
    hair: z.enum(AVATAR_OPTIONS.hair),
    hairColor: z.enum(AVATAR_OPTIONS.hairColor),
    outfit: z.enum(AVATAR_OPTIONS.outfit),
    outfitStyle: z.enum(AVATAR_OPTIONS.outfitStyle).default("tee"),
    accessory: z.enum(AVATAR_OPTIONS.accessory).default("none"),
  }),
});
export type Profile = z.infer<typeof profileSchema>;
/** A saved profile. The username is chosen once and cannot be changed. */
export type StoredProfile = Profile & { username: string };
export const onboardingSchema = z.object({
  ...identitySchema.shape, ...basicsSchema.shape, ...consentSchema.shape, avatar: profileSchema.shape.avatar,
});
export type Onboarding = z.infer<typeof onboardingSchema>;

export type AccessState = "signed-out" | "unverified" | "onboarding" | "ready";
/** The one place that decides what a visitor may see. */
export function accessState(user: { emailVerified: boolean } | null, hasProfile: boolean): AccessState {
  if (!user) return "signed-out";
  if (!user.emailVerified) return "unverified";
  return hasProfile ? "ready" : "onboarding";
}

export type FieldErrors = Record<string, string>;

/** Validate input and return either the parsed data or the first message for each field. */
export function validate<T>(schema: z.ZodType<T>, input: unknown): { data: T; errors?: never } | { data?: never; errors: FieldErrors } {
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { errors };
}

/** Only allow same-site paths as post-sign-in destinations. */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
export * from "./directory";
export * from "./characters";
export * from "./economy";
export * from "./roadnet";
export * from "./traffic";
export * from "./npcs";
export * from "./streets";
export * from "./interiors";
export * from "./progress";
export * from "./wardrobe";
export * from "./net";
export * from "./emote-ids";
