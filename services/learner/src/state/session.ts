import type { Account } from "../api/account";

/**
 * The session token in use right now. With fingerprint sign-in on, the saved copy of the account has an empty token
 * (the real one is locked in the phone's Keystore), so the token is held here once the fingerprint has opened it,
 * and dropped again when the app locks.
 */
let held = "";

export function holdToken(token: string): void {
  held = token;
}

export function tokenOf(account: Account | undefined): string {
  return held || account?.token || "";
}
