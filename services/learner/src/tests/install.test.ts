import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, getJson, readyPack } from "../db/db";
import { contentHash, sha256Hex } from "../lib/crypto";
import { readZip } from "../lib/zip";
import { downloadWithResume, exportPack, importPack, installAudio, installPack, planInstall, dbPartialStore } from "../sync/install";
import { classIndex, installFakeRegistry, manifestOf, packDir, listFiles, readPackFile, resetDb } from "./helpers";
import type { Content } from "../lib/types";

const noSleep = { sleepFn: async () => undefined };

beforeEach(async () => {
  await resetDb();
  vi.unstubAllGlobals();
});

describe("content hash", () => {
  it("recomputes the manifest contentHash for both golden packs", async () => {
    for (const v of [1, 2] as const) {
      const m = manifestOf(v);
      expect(await contentHash(m.files)).toBe(m.contentHash);
    }
  });
});

describe("delta planner", () => {
  it("plans only content.json when v1 (core) is installed and v2 arrives", () => {
    const v1 = new Map(manifestOf(1).files.map((f) => [f.path, f.sha256]));
    const plan = planInstall(manifestOf(2), v1, false);
    expect(plan.download.map((f) => f.path)).toEqual(["content.json"]);
    expect(plan.skipped.some((f) => f.path === "embeddings.json")).toBe(true);
    expect(plan.skipped.some((f) => f.path.startsWith("audio/"))).toBe(true);
  });
  it("downloads every core file on a first install and skips server files", () => {
    const plan = planInstall(manifestOf(1), new Map(), false);
    expect(plan.download.map((f) => f.path).sort()).toEqual(
      ["audio.json", "content.json", "glossary.json", "media/leaf-gas-exchange.svg", "mindmap.json", "qa.json", "study.json"],
    );
  });
});

describe("resumable download", () => {
  it("resumes with a Range header after the stream breaks", async () => {
    const reg = installFakeRegistry();
    reg.failOnce.set("content.json", "mid-stream");
    const store = dbPartialStore("how-plants-make-food", 1, "content.json");
    const bytes = await downloadWithResume("http://x/packs/how-plants-make-food/1/content.json", store, noSleep);
    expect(Buffer.from(bytes).equals(Buffer.from(readPackFile(1, "content.json")))).toBe(true);
    expect(reg.rangeHeaders).toHaveLength(1);
    expect(reg.rangeHeaders[0]).toMatch(/^bytes=\d+-$/);
  });
  it("gives up after three attempts on network errors", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });
    const store = dbPartialStore("c", 1, "content.json");
    await expect(downloadWithResume("http://x/y", store, noSleep)).rejects.toThrow();
  });
});

describe("install, update and verification", () => {
  it("installs v1, then updates to v2 downloading exactly manifest.json and content.json", async () => {
    const reg = installFakeRegistry();
    const chapter1 = classIndex(1).chapters[0];
    await installPack("K7M2QX", chapter1, noSleep);
    const pack1 = await readyPack("how-plants-make-food");
    expect(pack1?.version).toBe(1);
    expect(reg.requested).not.toContain("1/embeddings.json");
    reg.requested.length = 0;
    await installPack("K7M2QX", classIndex(2).chapters[0], noSleep);
    expect(reg.requested.sort()).toEqual(["2/content.json", "2/manifest.json"]);
    const pack2 = await readyPack("how-plants-make-food");
    expect(pack2?.version).toBe(2);
    expect(await db.packs.count()).toBe(1);
    expect(await db.files.filter((f) => f.version === 1).count()).toBe(0);
    const content = await getJson<Content>("how-plants-make-food", 2, "content.json");
    expect(content?.paragraphs.length).toBe(5);
  });

  it("keeps the old version when a downloaded file is tampered", async () => {
    const reg = installFakeRegistry();
    await installPack("K7M2QX", classIndex(1).chapters[0], noSleep);
    reg.tamper.add("content.json");
    await expect(installPack("K7M2QX", classIndex(2).chapters[0], noSleep)).rejects.toMatchObject({ code: "hash_mismatch" });
    const pack = await readyPack("how-plants-make-food");
    expect(pack?.version).toBe(1);
    expect(await db.files.get(["how-plants-make-food", 2, "content.json"])).toBeUndefined();
    expect(await db.packs.get(["how-plants-make-food", 2])).toBeUndefined();
    expect(await getJson<Content>("how-plants-make-food", 1, "content.json")).toBeDefined();
  });

  it("resumes an interrupted install without re-downloading verified files", async () => {
    const reg = installFakeRegistry();
    const chapter = classIndex(1).chapters[0];
    let calls = 0;
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u: RequestInfo | URL, i?: RequestInit) => {
      if (String(u).endsWith("study.json") && calls++ < 3) throw new TypeError("offline");
      return real(u, i);
    });
    await expect(installPack("K7M2QX", chapter, noSleep)).rejects.toMatchObject({ code: "network" });
    expect((await db.packs.get(["how-plants-make-food", 1]))?.status).toBe("installing");
    expect(await readyPack("how-plants-make-food")).toBeUndefined();
    reg.requested.length = 0;
    await installPack("K7M2QX", chapter, noSleep);
    expect(reg.requested.filter((r) => r.endsWith("content.json"))).toHaveLength(0);
    expect((await readyPack("how-plants-make-food"))?.version).toBe(1);
  });

  it("installs audio on demand and reports it ready", async () => {
    installFakeRegistry();
    await installPack("K7M2QX", classIndex(1).chapters[0], noSleep);
    await installAudio("how-plants-make-food", noSleep);
    expect((await readyPack("how-plants-make-food"))?.audioReady).toBe(true);
    expect(await db.files.get(["how-plants-make-food", 1, "audio/p001.s01.standard.opus"])).toBeDefined();
  });
});

describe("registry layout v2: class packs (plan 6.12)", () => {
  const classChapter = (code: string, v: 1 | 2) => {
    const ch = classIndex(v).chapters[0];
    return { ...ch, manifestUrl: `/class-packs/${code}/how-plants-make-food/${v}/manifest.json` };
  };

  it("fetches every file from the folder of manifestUrl, also audio installed later", async () => {
    const reg = installFakeRegistry();
    await installPack("AAAAA1", classChapter("AAAAA1", 1), noSleep);
    expect(reg.paths.length).toBeGreaterThan(3);
    expect(reg.paths.every((p) => p.startsWith("/class-packs/AAAAA1/how-plants-make-food/1/"))).toBe(true);
    reg.paths.length = 0;
    await installAudio("how-plants-make-food", noSleep);
    expect(reg.paths.length).toBeGreaterThan(0);
    expect(reg.paths.every((p) => p.startsWith("/class-packs/AAAAA1/"))).toBe(true);
  });

  it("the same pack listed by another class is not downloaded again; the row moves to the new class", async () => {
    const reg = installFakeRegistry();
    await installPack("AAAAA1", classChapter("AAAAA1", 1), noSleep);
    reg.paths.length = 0;
    const row = await installPack("BBBBB2", classChapter("BBBBB2", 1), noSleep);
    expect(reg.paths).toEqual(["/class-packs/BBBBB2/how-plants-make-food/1/manifest.json"]);
    expect(row.classCode).toBe("BBBBB2");
    expect(row.baseUrl).toContain("/class-packs/BBBBB2/");
  });

  it("refuses a manifest that is not the chapter and version the class index lists", async () => {
    installFakeRegistry();
    const wrong = { ...classChapter("AAAAA1", 2), version: 1 };
    await expect(installPack("AAAAA1", wrong, noSleep)).rejects.toMatchObject({ code: "invalid" });
    expect(await readyPack("how-plants-make-food")).toBeUndefined();
  });
});

describe("export and import", () => {
  it("exports, erases, imports and verifies; rejects a tampered file", async () => {
    installFakeRegistry();
    await installPack("K7M2QX", classIndex(1).chapters[0], noSleep);
    const zip = await exportPack("how-plants-make-food");
    const names = (await readZip(zip)).map((e) => e.name);
    expect(names).toContain("manifest.json");
    expect(names).not.toContain("embeddings.json");
    await resetDb();
    const pack = await importPack(zip);
    expect(pack.version).toBe(1);
    expect(pack.imported).toBe(true);
    expect(await getJson<Content>("how-plants-make-food", 1, "content.json")).toBeDefined();

    await resetDb();
    const entries = await readZip(zip);
    const bad = entries.map((e) => (e.name === "content.json" ? { ...e, data: new TextEncoder().encode(new TextDecoder().decode(e.data).replace("पौधे", "पेड़")) } : e));
    const { writeZip } = await import("../lib/zip");
    await expect(importPack(writeZip(bad))).rejects.toMatchObject({ code: "hash_mismatch" });
    expect(await readyPack("how-plants-make-food")).toBeUndefined();
  });

  it("imports the shared tampered zip fixture as a failure", async () => {
    const { readFileSync } = await import("node:fs");
    const bytes = new Uint8Array(readFileSync("../../contracts/fixtures/invalid-hash-mismatch.zip"));
    await expect(importPack(bytes)).rejects.toBeDefined();
  });

  it("refuses to export a non-redistributable chapter", async () => {
    installFakeRegistry();
    await installPack("K7M2QX", classIndex(1).chapters[0], noSleep);
    const row = (await readyPack("how-plants-make-food"))!;
    row.manifest.license.redistributable = false;
    await db.packs.put(row);
    await expect(exportPack("how-plants-make-food")).rejects.toMatchObject({ code: "not_redistributable" });
  });
});

describe("fixtures", () => {
  it("golden v1 files all hash to the manifest values", async () => {
    for (const f of manifestOf(1).files.filter((x) => x.role === "client")) {
      expect(await sha256Hex(readPackFile(1, f.path))).toBe(f.sha256);
    }
    expect(listFiles(packDir(1)).length).toBeGreaterThan(10);
  });
});
