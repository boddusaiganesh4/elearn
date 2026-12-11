const HOLDER_KEY = "studio.holder";

/** A random id per browser tab (sessionStorage is per tab), sent as the lock holder. */
export function tabHolder(): string {
  let h = window.sessionStorage.getItem(HOLDER_KEY);
  if (!h) {
    h = crypto.randomUUID();
    window.sessionStorage.setItem(HOLDER_KEY, h);
  }
  return h;
}
