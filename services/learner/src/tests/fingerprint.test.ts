import { beforeEach, describe, expect, it, vi } from "vitest";

const plugin = vi.hoisted(() => ({
  isAvailable: vi.fn(),
  setData: vi.fn(),
  getSecureData: vi.fn(),
  deleteData: vi.fn(),
}));
const native = vi.hoisted(() => ({ on: true }));

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.on } }));
vi.mock("@capgo/capacitor-native-biometric", () => ({
  NativeBiometric: plugin,
  AccessControl: { NONE: 0, BIOMETRY_CURRENT_SET: 1, BIOMETRY_ANY: 2 },
  BiometricAuthError: { BIOMETRICS_UNAVAILABLE: 1, USER_LOCKOUT: 2, BIOMETRICS_NOT_ENROLLED: 3, USER_TEMPORARY_LOCKOUT: 4, SYSTEM_CANCEL: 15, USER_CANCEL: 16, USER_FALLBACK: 17 },
}));

import { biometricState, clearToken, reasonOf, saveToken, unlockToken } from "../lib/biometric";

const text = { title: "t", subtitle: "s", cancel: "c" };

beforeEach(() => {
  native.on = true;
  for (const f of Object.values(plugin)) f.mockReset();
});

describe("fingerprint sign-in", () => {
  it("does nothing in a browser or the installed PWA", async () => {
    native.on = false;
    expect(await biometricState()).toBe("unavailable");
    await clearToken();
    expect(plugin.deleteData).not.toHaveBeenCalled();
  });

  it("tells a phone with a fingerprint from one without", async () => {
    plugin.isAvailable.mockResolvedValueOnce({ isAvailable: true });
    expect(await biometricState()).toBe("ready");
    plugin.isAvailable.mockResolvedValueOnce({ isAvailable: false, errorCode: 3 });
    expect(await biometricState()).toBe("none_enrolled");
    plugin.isAvailable.mockResolvedValueOnce({ isAvailable: false, errorCode: 1 });
    expect(await biometricState()).toBe("unavailable");
    plugin.isAvailable.mockRejectedValueOnce(new Error("boom"));
    expect(await biometricState()).toBe("unavailable");
  });

  it("locks the token behind the fingerprint, never the password", async () => {
    plugin.setData.mockResolvedValue(undefined);
    expect(await saveToken("tok-123", text)).toBe(true);
    const call = plugin.setData.mock.calls[0][0] as { value: string; accessControl: number };
    expect(call.value).toBe("tok-123");
    expect(call.accessControl).toBe(2);
    plugin.setData.mockRejectedValueOnce({ code: 16 });
    expect(await saveToken("tok-123", text)).toBe(false);
  });

  it("gives the token back only after the fingerprint prompt succeeds", async () => {
    plugin.getSecureData.mockResolvedValueOnce({ value: "tok-123" });
    expect(await unlockToken(text)).toEqual({ ok: true, token: "tok-123" });
    plugin.getSecureData.mockRejectedValueOnce({ code: 16 });
    expect(await unlockToken(text)).toEqual({ ok: false, reason: "cancelled" });
    plugin.getSecureData.mockRejectedValueOnce({ code: 21 });
    expect(await unlockToken(text)).toEqual({ ok: false, reason: "changed" });
    plugin.getSecureData.mockRejectedValueOnce({ code: 4 });
    expect(await unlockToken(text)).toEqual({ ok: false, reason: "locked_out" });
    plugin.getSecureData.mockRejectedValueOnce(new Error("x"));
    expect(await unlockToken(text)).toEqual({ ok: false, reason: "failed" });
  });

  it("maps plugin codes to something the screen can explain", () => {
    expect(reasonOf({ code: "16" })).toBe("cancelled");
    expect(reasonOf({ code: 2 })).toBe("locked_out");
    expect(reasonOf({ code: 3 })).toBe("changed");
    expect(reasonOf(undefined)).toBe("failed");
  });

  it("forgets the saved token on sign-out", async () => {
    plugin.deleteData.mockResolvedValue(undefined);
    await clearToken();
    expect(plugin.deleteData).toHaveBeenCalledWith({ key: "session.token" });
  });
});
