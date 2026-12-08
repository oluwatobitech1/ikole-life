// Grant or remove a staff role. Run by the project owner, with their own Google credentials:
//   pnpm set-role <project-id> <uid> admin|moderator|none
import { admin } from "./admin";

async function main() {
  const [projectId, uid, role] = process.argv.slice(2);
  if (!projectId || !uid || !["admin", "moderator", "none"].includes(role ?? "")) {
    throw new Error("Usage: pnpm set-role <project-id> <uid> admin|moderator|none");
  }
  const { auth } = admin(projectId);
  const claims = { ...(await auth.getUser(uid)).customClaims };
  if (role === "none") delete claims.role;
  else claims.role = role;
  await auth.setCustomUserClaims(uid, claims);
  await auth.revokeRefreshTokens(uid);
  console.log(`${uid} in ${projectId}: role ${role}. They must sign in again.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
