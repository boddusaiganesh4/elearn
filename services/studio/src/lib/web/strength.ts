/**
 * The strength meter under a new password: 0 (too short) to 4 (strong). It guides; the server decides what is accepted.
 * Length counts most, as NIST SP 800-63B advises; repeated characters and the email address score low.
 */
export function passwordStrength(password: string, minLength: number, email = ""): 0 | 1 | 2 | 3 | 4 {
  const p = password.normalize("NFKC");
  const length = [...p].length;
  if (length < minLength) return 0;
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  if (new Set(p).size < 5 || (local.length >= 4 && p.toLowerCase().includes(local))) return 1;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter((k) => k.test(p)).length;
  const score = 1 + Number(length >= 12) + Number(length >= 16) + Number(kinds >= 3);
  return Math.min(4, score) as 1 | 2 | 3 | 4;
}
