// Browser or Node; paths are ASCII so default sort equals code-point sort.
export async function contentHash(files: { path: string; sha256: string }[]): Promise<string> {
  const text = [...files]
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .map((f) => `${f.path}\n${f.sha256}\n`)
    .join("");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
