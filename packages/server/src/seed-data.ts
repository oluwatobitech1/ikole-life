// Fictional test people only. example.com addresses can never receive mail.
export const SEED_PASSWORD = "local-test-only-123";
const avatar = (outfit: string, hair: string) => ({ skin: "#6f4320", hair, hairColor: "#17120f", outfit, outfitStyle: "tee", accessory: "none" });

export const SEED_USERS = [
  { uid: "testada", email: "ada.test@example.com", role: undefined, profile: { displayName: "Test Ada", username: "test_ada", bio: "Fictional test user.", avatar: avatar("#26347a", "afro") } },
  { uid: "testbayo", email: "bayo.test@example.com", role: undefined, profile: { displayName: "Test Bayo", username: "test_bayo", bio: "Fictional test user.", avatar: avatar("#2f6b4f", "short") } },
  { uid: "testchidi", email: "chidi.test@example.com", role: undefined, profile: { displayName: "Test Chidi", username: "test_chidi", bio: "Fictional test user.", avatar: avatar("#a8432a", "braids") } },
  { uid: "testmod", email: "moderator.test@example.com", role: "moderator", profile: { displayName: "Test Moderator", username: "test_moderator", bio: "Fictional test user.", avatar: avatar("#d99a2b", "wrap") } },
  { uid: "testadmin", email: "admin.test@example.com", role: "admin", profile: { displayName: "Test Admin", username: "test_admin", bio: "Fictional test user.", avatar: avatar("#26347a", "short") } },
] as const;
