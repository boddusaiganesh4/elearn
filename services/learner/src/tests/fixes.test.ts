import { beforeEach, describe, expect, it, vi } from "vitest";
import Dexie from "dexie";
import { db, updateProgress } from "../db/db";
import { withoutIds } from "../lib/cleanIds";
import { paragraphsRead, percentRead } from "../lib/progress";
import { saveFile } from "../lib/saveFile";
import { exportProgress, importProgress } from "../state/reviews";
import { pollReplies, recordEvent } from "../sync/outbox";
import { resetDb } from "./helpers";
import { errorsFor } from "./schema";

const phone = vi.hoisted(() => ({ share: vi.fn(), write: vi.fn() }));
vi.mock("@capacitor/core", async (original) => ({
  ...(await original<typeof import("@capacitor/core")>()),
  Capacitor: { isNativePlatform: () => true },
}));
vi.mock("@capacitor/share", () => ({ Share: { share: phone.share } }));
vi.mock("@capacitor/filesystem", () => ({ Directory: { Cache: "CACHE" }, Filesystem: { writeFile: phone.write } }));

const ctx = { classCode: "K7M2QX", chapterId: "how-plants-make-food", chapterVersion: 1 };

beforeEach(async () => {
  await resetDb();
  vi.unstubAllGlobals();
  phone.share.mockReset();
  phone.write.mockReset().mockResolvedValue({ uri: "file:///cache/share/a.zip" });
});

describe("internal paragraph codes in study text", () => {
  it("are replaced, and a bracket that only cites them goes", () => {
    expect(withoutIds("Look at the first words of paragraph p002.", "en")).toBe("Look at the first words of this part of the chapter.");
    expect(withoutIds("Leaves make food (p002, p003).", "en")).toBe("Leaves make food.");
    expect(withoutIds("See p002 and p003 again.", "en")).toBe("See this part of the chapter again.");
    expect(withoutIds("अनुच्छेद p002 फिर पढ़ें।", "hi")).toBe("अध्याय का यह भाग फिर पढ़ें।");
    expect(withoutIds("पत्ती [p004] हरी है।", "hi")).toBe("पत्ती हरी है।");
    // Before a postposition the Hindi phrase takes its other form.
    expect(withoutIds("p001 में देखें।", "hi")).toBe("अध्याय के इस भाग में देखें।");
    expect(withoutIds("पैराग्राफ p002 की पहली पंक्ति पढ़ें।", "hi")).toBe("अध्याय के इस भाग की पहली पंक्ति पढ़ें।");
    expect(withoutIds("Look at the paragraph p002.", "en")).toBe("Look at this part of the chapter.");
    expect(withoutIds("Paragraph p002 explains it.", "en")).toBe("This part of the chapter explains it.");
  });
  it("leave ordinary text and glossary markers alone", () => {
    for (const text of ["Vitamin B12 and CO2", "The map100 shows p1", "[[chlorophyll|क्लोरोफिल]] हरा है।", "Stop 2002 pop300x"]) {
      expect(withoutIds(text, "en")).toBe(text);
    }
  });
});

describe("how much of a chapter has been read", () => {
  const ids = ["p001", "p002", "p003", "p004"];
  it("counts the paragraphs read, not where the screen is now", () => {
    expect(percentRead({ seen: ["p001", "p002", "p003", "p004"], lastParagraph: "p001" }, ids)).toBe(100);
    expect(percentRead({ seen: ["p004"], lastParagraph: "p004" }, ids)).toBe(25);
    expect(percentRead(undefined, ids)).toBe(0);
  });
  it("keeps what an older version had recorded, and ignores paragraphs the chapter no longer has", () => {
    expect([...paragraphsRead({ lastParagraph: "p002" }, ids)]).toEqual(["p001", "p002"]);
    expect(percentRead({ seen: ["p001", "p099"] }, ids)).toBe(25);
  });
  it("keeps every paragraph when two are saved at the same moment", async () => {
    await Promise.all(["p001", "p002"].map((id) => updateProgress(ctx.chapterId, (p) => { p.seen = [...(p.seen ?? []), id]; })));
    expect((await db.progress.get(ctx.chapterId))?.seen?.sort()).toEqual(["p001", "p002"]);
  });
  it("survives a progress backup and its load", async () => {
    await updateProgress(ctx.chapterId, (p) => { p.seen = ["p001"]; });
    const backup = await (await exportProgress()).text();
    await updateProgress(ctx.chapterId, (p) => { p.seen = ["p002"]; });
    await importProgress(backup);
    expect((await db.progress.get(ctx.chapterId))?.seen?.sort()).toEqual(["p001", "p002"]);
  });
});

describe("a report with progress sharing off", () => {
  const report = { sentenceId: "p001.s01", reason: "confusing" };
  it("is not queued on its own", async () => {
    expect(await recordEvent("sentence_flagged", report, ctx)).toBeNull();
  });
  it("is queued when the learner agrees to send that one", async () => {
    const event = await recordEvent("sentence_flagged", report, ctx, { consented: true });
    expect(errorsFor(event)).toEqual([]);
    expect(await db.outbox.count()).toBe(1);
  });
});

describe("teacher replies", () => {
  const serve = (text: string, repliedAt: string) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ replies: [{ eventId: "E1", text, repliedAt }] }), { status: 200 })));

  it("takes a corrected reply and marks it new again", async () => {
    serve("At night it makes food.", "2026-12-20T10:00:00Z");
    expect(await pollReplies(ctx.classCode, "0123456789abcdef")).toBe(1);
    await db.replies.update("E1", { seen: true });
    serve("At night it does not make food.", "2026-12-20T11:00:00Z");
    expect(await pollReplies(ctx.classCode, "0123456789abcdef")).toBe(1);
    expect(await db.replies.get("E1")).toMatchObject({ text: "At night it does not make food.", seen: false });
  });
  it("keeps a reply read when it is read while the replies are being fetched", async () => {
    serve("Same.", "2026-12-20T10:00:00Z");
    await pollReplies(ctx.classCode, "0123456789abcdef");
    const get = db.replies.get.bind(db.replies);
    let reading: Promise<unknown> | undefined;
    const spy = vi.spyOn(db.replies, "get").mockImplementation(((id: string) => get(id).then((row) => {
      reading ??= Dexie.ignoreTransaction(() => db.replies.update("E1", { seen: true }));
      return row;
    })) as never);
    await pollReplies(ctx.classCode, "0123456789abcdef");
    await reading;
    spy.mockRestore();
    expect((await db.replies.get("E1"))?.seen).toBe(true);
  });
  it("leaves an unchanged reply read", async () => {
    serve("Same.", "2026-12-20T10:00:00Z");
    await pollReplies(ctx.classCode, "0123456789abcdef");
    await db.replies.update("E1", { seen: true });
    expect(await pollReplies(ctx.classCode, "0123456789abcdef")).toBe(0);
    expect((await db.replies.get("E1"))?.seen).toBe(true);
  });
});

describe("saving a file in the Android app", () => {
  const blob = new Blob(["hello"], { type: "text/plain" });
  beforeEach(() => {
    // Node has no FileReader.
    vi.stubGlobal("FileReader", class {
      result = "data:text/plain;base64,aGVsbG8=";
      onload: (() => void) | null = null;
      readAsDataURL() { queueMicrotask(() => this.onload?.()); }
    });
  });
  it("writes the file and hands it to the share sheet", async () => {
    phone.share.mockResolvedValue({});
    expect(await saveFile(blob, "a.txt")).toBe("shared");
    expect(phone.write).toHaveBeenCalledWith(expect.objectContaining({ path: "share/a.txt", data: "aGVsbG8=" }));
    expect(phone.share).toHaveBeenCalledWith(expect.objectContaining({ files: ["file:///cache/share/a.zip"] }));
  });
  it("says so when the person closes the sheet", async () => {
    phone.share.mockRejectedValue(new Error("Share canceled"));
    expect(await saveFile(blob, "a.txt")).toBe("cancelled");
  });
  it("fails loudly when the file cannot be shared", async () => {
    phone.share.mockRejectedValue(new Error("Unsupported url"));
    await expect(saveFile(blob, "a.txt")).rejects.toThrow("Unsupported url");
  });
});
