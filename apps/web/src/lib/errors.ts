const messages: Record<string, string> = {
  "auth/email-already-in-use": "That email already has an account. Sign in or reset your password.",
  "auth/invalid-credential": "The email or password is incorrect.",
  "auth/wrong-password": "The email or password is incorrect.",
  "auth/user-not-found": "The email or password is incorrect.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, then try again.",
  "auth/network-request-failed": "Network problem. Check your connection and try again.",
  "auth/weak-password": "Choose a longer password.",
  "auth/popup-closed-by-user": "The Google window closed before sign-in finished.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups and try again.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/user-token-expired": "Your session has ended. Sign in again.",
  "auth/invalid-user-token": "Your session has ended. Sign in again.",
  "auth/requires-recent-login": "For safety, sign out, sign in again, then retry.",
  "auth/operation-not-allowed": "That sign-in method is not available.",
  "auth/unauthorized-domain": "That sign-in method is not available on this address.",
  "auth/account-exists-with-different-credential": "That email already uses another sign-in method.",
  "auth/password-does-not-meet-requirements": "Choose a stronger password.",
  "permission-denied": "You don't have permission to do that.",
  unavailable: "Can't reach the server. Check your connection and try again.",
  timeout: "The server took too long to reply. Check your connection and try again.",
  "not-configured": "Accounts are not set up on this site yet.",
};

export const errorCode = (e: unknown): string =>
  (e as { code?: string })?.code ?? (e as Error)?.message ?? "";

export const errorMessage = (e: unknown): string =>
  messages[errorCode(e)] ?? "Something went wrong. Please try again.";
