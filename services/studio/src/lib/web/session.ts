const TOKEN_KEY = "studio.token";
const HOLDER_KEY = "studio.holder";

export const getToken = (): string => (typeof window === "undefined" ? "" : (window.sessionStorage.getItem(TOKEN_KEY) ?? ""));
export const setToken = (t: string) => window.sessionStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => window.sessionStorage.removeItem(TOKEN_KEY);

/** A random id per browser tab (sessionStorage is per tab), sent as the lock holder. */
export function tabHolder(): string {
  let h = window.sessionStorage.getItem(HOLDER_KEY);
  if (!h) {
    h = crypto.randomUUID();
    window.sessionStorage.setItem(HOLDER_KEY, h);
  }
  return h;
}
