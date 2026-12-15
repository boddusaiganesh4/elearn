/**
 * Paragraph and sentence ids as people read them: p001 is shown as p1, p004.s02 as p4.s2.
 * For display only, also inside messages; stored ids keep their zeros because packs and links use them.
 */
export const shortId = (text: string) => text.replace(/\b([ps])0+(?=\d)/g, "$1");
