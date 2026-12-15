/** "p001" reads as "p1" and "s012" as "s12" for people. Stored ids never change. */
export function shortId(id: string): string {
  return id.replace(/\b([ps])0+(?=\d)/g, "$1");
}
