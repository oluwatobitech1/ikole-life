// Helpers that talk to the Auth emulator's own admin endpoints. Local only.
const HOST = "http://127.0.0.1:9099";
const PROJECT = "demo-ikole-life";
const owner = { authorization: "Bearer owner", "content-type": "application/json" };

export const clearAccounts = () => fetch(`${HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });

/** The code in the most recent email the emulator "sent" to this address. */
export async function emailedCode(email: string, type: "VERIFY_EMAIL" | "PASSWORD_RESET"): Promise<{ oobCode: string; oobLink: string } | undefined> {
  const body = (await (await fetch(`${HOST}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()) as { oobCodes: { email: string; requestType: string; oobCode: string; oobLink: string }[] };
  return body.oobCodes.filter((c) => c.email === email && c.requestType === type).at(-1);
}

async function admin(action: string, body: object) {
  const res = await fetch(`${HOST}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:${action}`, { method: "POST", headers: owner, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`emulator ${action} failed: ${res.status}`);
  return res.json();
}
export const disableAccount = (localId: string) => admin("update", { localId, disableUser: true });
export const deleteAccount = (localId: string) => admin("delete", { localId });
export async function accountId(email: string): Promise<string> {
  const body = (await admin("lookup", { email: [email] })) as { users: { localId: string }[] };
  return body.users[0].localId;
}
