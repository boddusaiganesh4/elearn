import { Capacitor } from "@capacitor/core";
import { AccessControl, BiometricAuthError, NativeBiometric } from "@capgo/capacitor-native-biometric";

/**
 * Fingerprint (or face) sign-in for the Android app, the way banking apps do it.
 * The session token is kept in Android's hardware-backed Keystore, locked behind the phone's own biometrics.
 * It comes out only after the phone's fingerprint prompt succeeds. The password is never stored.
 * In a browser or the installed PWA none of this exists: `isNativeApp()` is false and the screens never show.
 */
const KEY = "session.token";
/** The plugin's documented code for "nothing saved here" (the enum in its type file does not list it). */
const NO_PROTECTED_DATA = 21;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export type BiometricState = "ready" | "none_enrolled" | "unavailable";

/** Whether this phone can do it now. `none_enrolled`: the phone has no fingerprint set up yet (the person adds one in the phone's Settings). */
export async function biometricState(): Promise<BiometricState> {
  if (!isNativeApp()) return "unavailable";
  try {
    const r = await NativeBiometric.isAvailable({ useFallback: false });
    if (r.isAvailable) return "ready";
    return r.errorCode === BiometricAuthError.BIOMETRICS_NOT_ENROLLED ? "none_enrolled" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export interface PromptText {
  title: string;
  subtitle: string;
  cancel: string;
}

/** Locks the token behind the phone's fingerprint. Shows the system prompt once. Returns false if the person cancelled or it failed. */
export async function saveToken(token: string, text: PromptText): Promise<boolean> {
  try {
    await NativeBiometric.setData({ key: KEY, value: token, accessControl: AccessControl.BIOMETRY_ANY, title: text.title, negativeButtonText: text.cancel });
    return true;
  } catch {
    return false;
  }
}

export type Unlocked = { ok: true; token: string } | { ok: false; reason: "cancelled" | "locked_out" | "changed" | "failed" };

/** Shows the fingerprint prompt and, on success, returns the saved token. */
export async function unlockToken(text: PromptText): Promise<Unlocked> {
  try {
    const r = await NativeBiometric.getSecureData({ key: KEY, title: text.title, subtitle: text.subtitle, negativeButtonText: text.cancel });
    return r.value ? { ok: true, token: r.value } : { ok: false, reason: "changed" };
  } catch (e) {
    return { ok: false, reason: reasonOf(e) };
  }
}

/** Forgets the saved token (sign-out, turning the setting off, or signing in again with a password). */
export async function clearToken(): Promise<void> {
  if (!isNativeApp()) return;
  await NativeBiometric.deleteData({ key: KEY }).catch(() => undefined);
}

export function reasonOf(e: unknown): "cancelled" | "locked_out" | "changed" | "failed" {
  const code = Number((e as { code?: unknown } | null)?.code);
  if (code === BiometricAuthError.USER_CANCEL || code === BiometricAuthError.SYSTEM_CANCEL || code === BiometricAuthError.USER_FALLBACK) return "cancelled";
  if (code === BiometricAuthError.USER_LOCKOUT || code === BiometricAuthError.USER_TEMPORARY_LOCKOUT) return "locked_out";
  // Nothing saved, or the key was cancelled by Android because the phone's fingerprints were all removed.
  if (code === NO_PROTECTED_DATA || code === BiometricAuthError.BIOMETRICS_NOT_ENROLLED) return "changed";
  return "failed";
}
