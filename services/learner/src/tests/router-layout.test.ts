import { describe, expect, it } from "vitest";
import { chapterPath, parentOf, parseHash } from "../state/router";
import {
  allParents, ancestors, bounds, buildTree, expandToLevel, fitView, layout, panIntoView, visibleOrder, zoomAt,
} from "../components/study/mapLayout";
import { atLeast, sizeClassFor } from "@design/size-classes";
import type { MindNode } from "../lib/types";

describe("router (plan 3a)", () => {
  it("parses chapter tabs, tools and validated params", () => {
    expect(parseHash("#/chapter/how-plants/read?p=p003&level=simple")).toMatchObject({ name: "chapter", chapterId: "how-plants", tab: "read", paragraph: "p003", level: "simple" });
    expect(parseHash("#/chapter/how-plants/map?node=n12")).toMatchObject({ tab: "learn", tool: "map", node: "n12" });
    expect(parseHash("#/chapter/how-plants/glossary?term=t1")).toMatchObject({ tool: "glossary", term: "t1" });
    const bare = parseHash("#/chapter/how-plants");
    expect(bare.name).toBe("chapter");
    expect(bare.tab ?? bare.tool).toBeUndefined();
  });
  it("keeps old ?view= links working", () => {
    expect(parseHash("#/chapter/how-plants?view=mindmap")).toMatchObject({ tab: "learn", tool: "map" });
    expect(parseHash("#/chapter/how-plants?view=flashcards")).toMatchObject({ tool: "cards" });
  });
  it("rejects unsafe or unknown values and falls back", () => {
    expect(parseHash("#/chapter/Bad_ID!/read")).toEqual({ name: "home" });
    expect(parseHash("#/chapter/ok/read?p=<script>&level=huge").paragraph).toBeUndefined();
    expect(parseHash("#/chapter/ok/read?level=huge").level).toBeUndefined();
    const unknown = parseHash("#/chapter/ok/nope");
    expect(unknown.tab ?? unknown.tool).toBeUndefined();
    expect(parseHash("#/settings/reading")).toEqual({ name: "settings", section: "reading" });
    expect(parseHash("#/settings/zzz")).toEqual({ name: "settings", section: undefined });
    expect(parseHash("#/login")).toEqual({ name: "login" });
    expect(parseHash("#/join?code=ab12cd")).toEqual({ name: "login" });
    expect(parseHash("#/reset?token=stub-reset-token-0123456789")).toEqual({ name: "reset", token: "stub-reset-token-0123456789" });
    expect(parseHash("#/reset?token=short")).toEqual({ name: "reset", token: undefined });
    expect(parseHash("#/reset?token=<script>alert(1)</script>xxxxxxxxxxxx")).toEqual({ name: "reset", token: undefined });
    expect(parseHash("#/whatever")).toEqual({ name: "home" });
  });
  it("knows the page above a page that was opened by its address", () => {
    const up = (hash: string) => parentOf(parseHash(hash));
    expect(up("#/subjects")).toBe("/");
    expect(up("#/subject/K7M2QX")).toBe("/subjects");
    expect(up("#/book/K7M2QX/science-10")).toBe("/subjects"); // a textbook is a switch on the subject's page
    expect(up("#/settings/help")).toBe("/settings");
    expect(up("#/chapter/c1/quiz")).toBe("/chapter/c1/learn");
    expect(up("#/chapter/c1/teacher")).toBe("/chapter/c1/ask");
    expect(up("#/chapter/c1/pages")).toBe("/chapter/c1/read");
    expect(up("#/chapter/c1/learn")).toBe("/");
  });
  it("builds paths and leaves out empty params", () => {
    expect(chapterPath("c1", "read", { p: "p1", level: undefined })).toBe("/chapter/c1/read?p=p1");
    expect(chapterPath("c1", "map")).toBe("/chapter/c1/map");
  });
});

describe("size classes (plan 3b.1)", () => {
  it("maps widths to classes at the shared thresholds", () => {
    expect([320, 599, 600, 839, 840, 1199, 1200, 1599, 1600].map(sizeClassFor)).toEqual([
      "compact", "compact", "medium", "medium", "expanded", "expanded", "large", "large", "xlarge",
    ]);
    expect(atLeast("large", "expanded")).toBe(true);
    expect(atLeast("medium", "expanded")).toBe(false);
  });
});

const N = (id: string, parentId: string | null, depth: number): MindNode => ({ id, parentId, depth, label: id, paragraphIds: ["p1"] });
const nodes = [N("r", null, 0), N("a", "r", 1), N("b", "r", 1), N("a1", "a", 2), N("a2", "a", 2), N("b1", "b", 2), N("a1x", "a1", 3)];
const sizes = new Map(nodes.map((n) => [n.id, { w: n.id === "a" ? 200 : 120, h: 40 }]));

describe("mind map layout (plan 4.5)", () => {
  const tree = buildTree(nodes);

  it("orders visible nodes depth first and respects folding", () => {
    expect(visibleOrder(tree, new Set(["r"])).map((n) => n.id)).toEqual(["r", "a", "b"]);
    expect(visibleOrder(tree, new Set(["r", "a"])).map((n) => n.id)).toEqual(["r", "a", "a1", "a2", "b"]);
  });

  it("expands to a level and lists all parents", () => {
    expect([...expandToLevel(tree, 1)]).toEqual([]);
    expect([...expandToLevel(tree, 2)]).toEqual(["r"]);
    expect([...expandToLevel(tree, 3)].sort()).toEqual(["a", "b", "r"]);
    expect([...allParents(tree)].sort()).toEqual(["a", "a1", "b", "r"]);
    expect(ancestors(tree, "a1x")).toEqual(["a1", "a", "r"]);
  });

  it("keeps columns stable when a branch opens (mental map)", () => {
    const closed = layout(tree, new Set(["r"]), sizes);
    const open = layout(tree, new Set(["r", "a"]), sizes);
    expect(closed.get("a")?.x).toBe(open.get("a")?.x);
    expect(closed.get("b")?.x).toBe(open.get("b")?.x);
    // Column 2 starts after the widest depth-1 node (200) plus the gap, whether or not it is visible yet.
    expect(open.get("a1")?.x).toBe((closed.get("a")?.x ?? 0) + 200 + 56);
  });

  it("centres parents on their children and never overlaps siblings", () => {
    const pos = layout(tree, new Set(["r", "a", "b"]), sizes);
    const centre = (id: string) => (pos.get(id)?.y ?? 0) + 20;
    expect(centre("a")).toBeCloseTo((centre("a1") + centre("a2")) / 2);
    const ys = ["a1", "a2", "b1"].map((id) => pos.get(id)?.y ?? 0);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(40);
  });

  it("fits, zooms around a point and pans the minimum to reveal a box", () => {
    const pos = layout(tree, new Set(["r", "a", "b"]), sizes);
    const box = bounds(pos, sizes);
    const v = fitView(box, 800, 600);
    expect(v.k).toBeLessThanOrEqual(1.1);
    expect(box.x * v.k + v.x).toBeGreaterThanOrEqual(31);
    const z = zoomAt({ x: 0, y: 0, k: 1 }, 2, 100, 100);
    expect((100 - z.x) / z.k).toBeCloseTo(100); // the point under the cursor stays put
    expect(zoomAt({ x: 0, y: 0, k: 1 }, 99, 0, 0).k).toBe(2);
    const view = { x: 0, y: 0, k: 1 };
    expect(panIntoView(view, { x: 30, y: 30, w: 50, h: 50 }, 800, 600)).toBe(view);
    expect(panIntoView(view, { x: 900, y: 30, w: 50, h: 50 }, 800, 600).x).toBe(800 - 24 - 950);
  });
});

describe("library addresses", () => {
  it("reads class, subject and textbook pages", () => {
    expect(parseHash("#/subjects")).toEqual({ name: "subjects", classKey: undefined });
    expect(parseHash("#/subjects/6-a")).toEqual({ name: "subjects", classKey: "6-a" });
    // The address before the class page became part of Subjects.
    expect(parseHash("#/class/6-a")).toEqual({ name: "subjects", classKey: "6-a" });
    expect(parseHash("#/class/6-%E0%A4%85")).toEqual({ name: "subjects", classKey: "6-%E0%A4%85" });
    expect(parseHash("#/subject/K7M2QX")).toEqual({ name: "subject", classCode: "K7M2QX" });
    expect(parseHash("#/book/K7M2QX/science-10")).toEqual({ name: "book", classCode: "K7M2QX", bookId: "science-10" });
    expect(parseHash("#/book/K7M2QX/_other")).toEqual({ name: "book", classCode: "K7M2QX", bookId: "_other" });
  });
  it("goes home on a broken address", () => {
    for (const bad of ["#/class", "#/subject/abc", "#/book/K7M2QX", "#/book/K7M2QX/Not A Book"]) expect(parseHash(bad)).toEqual({ name: "home" });
  });
});
