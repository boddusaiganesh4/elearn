import { describe, expect, it } from "vitest";
import { addChild, indent, move, outdent, outlineProblems, patchNode, removeNode, toMarkdown } from "@/lib/web/outline";
import { filterFlags, flagCountByParagraph, flagRows, openBlockers } from "@/lib/web/flags";
import { plainText, splitMarkers } from "@/lib/web/markers";
import { lensOf, stepQueue, triageQueue, wordDiff } from "@/lib/web/review";
import { goldenDraft } from "./helpers";
import type { MindNode } from "@/lib/types";

const n = (id: string, parentId: string | null, depth: number, paragraphIds = ["p001"]): MindNode => ({ id, parentId, depth, label: id, paragraphIds });
const map = (): MindNode[] => [n("root", null, 0), n("a", "root", 1), n("a1", "a", 2), n("b", "root", 1), n("c", "root", 1)];
const ids = (nodes: MindNode[]) => nodes.map((x) => `${x.id}:${x.depth}:${x.parentId}`);

describe("mind-map outline editor", () => {
  it("indents a chunk under its previous sibling only when depth allows", () => {
    expect(indent(map(), "a")).toEqual(map()); // first sibling
    expect(indent(map(), "root")).toEqual(map());
    const r = indent([n("root", null, 0), n("a", "root", 1), n("b", "root", 1)], "b");
    expect(ids(r)).toEqual(["root:0:null", "a:1:root", "b:2:a"]);
    // a chunk that already has children would end at depth 3: refused
    const deep = [n("root", null, 0), n("a", "root", 1), n("b", "root", 1), n("b1", "b", 2)];
    expect(indent(deep, "b")).toEqual(deep);
  });

  it("outdents a card to a chunk right after its parent; chunks stay chunks", () => {
    expect(ids(outdent(map(), "a1"))).toEqual(["root:0:null", "a:1:root", "a1:1:root", "b:1:root", "c:1:root"]);
    expect(outdent(map(), "a")).toEqual(map());
  });

  it("moves siblings with their subtrees", () => {
    expect(ids(move(map(), "a", 1))).toEqual(["root:0:null", "b:1:root", "a:1:root", "a1:2:a", "c:1:root"]);
    expect(move(map(), "a", -1)).toEqual(map());
    expect(move(map(), "c", 1)).toEqual(map());
  });

  it("edits labels without touching structure, deletes subtrees, never the root", () => {
    const edited = patchNode(map(), "a", { label: "New", id: "hacked", depth: 9 } as Partial<MindNode>);
    expect(edited[1]).toMatchObject({ id: "a", label: "New", depth: 1, parentId: "root" });
    expect(removeNode(map(), "a").map((x) => x.id)).toEqual(["root", "b", "c"]);
    expect(removeNode(map(), "root")).toEqual(map());
  });

  it("adds a child after the last descendant, up to depth 2", () => {
    const r = addChild(map(), "a", "a2", "A2", ["p002"]);
    expect(r.map((x) => x.id)).toEqual(["root", "a", "a1", "a2", "b", "c"]);
    expect(addChild(map(), "a1", "x", "X", ["p001"])).toEqual(map());
    expect(addChild(map(), "a", "a1", "dup", ["p001"])).toEqual(map());
  });

  it("refuses to save nodes without citations, empty or long labels, or a missing root", () => {
    expect(outlineProblems(map())).toEqual([]);
    expect(outlineProblems(patchNode(map(), "a1", { paragraphIds: [] }))[0]).toContain("needs at least one cited paragraph");
    expect(outlineProblems(patchNode(map(), "b", { label: " " }))).toContain("Every node needs a label.");
    expect(outlineProblems(patchNode(map(), "b", { label: "x".repeat(61) })).length).toBe(1);
    expect(outlineProblems(map().slice(1))).toContain("The map needs exactly one root.");
  });

  it("round-trips the golden mind map and prints markdown", () => {
    const nodes = goldenDraft().mindmap.nodes;
    expect(outlineProblems(nodes)).toEqual([]);
    expect(toMarkdown(nodes).split("\n")[0]).toMatch(/^- /);
  });
});

describe("flag filtering", () => {
  const draft = () => {
    const d = goldenDraft();
    d.flags = [
      { id: "f1", kind: "number_mismatch", message: "12 became 21", sentenceId: "p002.s01" },
      { id: "f2", kind: "low_confidence", message: "check", sentenceId: "p003.s01", resolved: true },
      { id: "f3", kind: "term_not_locked", message: "term", paragraphId: "p003" },
    ];
    d.content.paragraphs[4].sentences[0].status = "flagged";
    return d;
  };

  it("lists flags and flagged sentences, and filters open / resolved / all / kind", () => {
    const rows = flagRows(draft());
    expect(rows).toHaveLength(4);
    expect(filterFlags(rows, "open").map((r) => r.id)).toEqual(["f1", "f3", "sentence-p005.s01"]);
    expect(filterFlags(rows, "resolved").map((r) => r.id)).toEqual(["f2"]);
    expect(filterFlags(rows, "all")).toHaveLength(4);
    expect(filterFlags(rows, "all", "low_confidence").map((r) => r.id)).toEqual(["f2"]);
  });

  it("counts blockers and open flags per paragraph", () => {
    const rows = flagRows(draft());
    expect(openBlockers(rows)).toBe(2); // number_mismatch + flagged sentence
    expect(flagCountByParagraph(rows).get("p002")).toBe(1);
    expect(flagCountByParagraph(rows).get("p003")).toBe(1);
    expect(flagCountByParagraph(rows).get("p005")).toBe(1);
  });
});

describe("term markers", () => {
  it("splits and flattens [[termId|text]]", () => {
    expect(splitMarkers("a [[chlorophyll|क्लोरोफिल]] b")).toEqual([{ text: "a " }, { text: "क्लोरोफिल", termId: "chlorophyll" }, { text: " b" }]);
    expect(plainText("x [[t-1|y]] z")).toBe("x y z");
    expect(plainText("no markers")).toBe("no markers");
  });
});

describe("review canvas", () => {
  const draft = () => {
    const d = goldenDraft();
    for (const p of d.content.paragraphs) for (const s of p.sentences) { s.status = "draft"; s.confidence = 0.9; }
    d.flags = [
      { id: "f-term", kind: "term_not_locked", message: "term", paragraphId: "p003" },
      { id: "f-num", kind: "number_mismatch", message: "12 became 21", sentenceId: "p004.s01" },
      { id: "f-low", kind: "low_confidence", message: "check", sentenceId: "p002.s01" },
      { id: "f-cite", kind: "missing_citation", message: "no source", sentenceId: "p004.s01" },
      { id: "f-done", kind: "number_mismatch", message: "fixed", sentenceId: "p001.s01", resolved: true },
    ];
    d.content.paragraphs[4].sentences[0].status = "flagged";
    d.content.paragraphs[2].sentences[1].confidence = 0.4;
    return d;
  };

  it("orders open items by risk, then reading order, one item per sentence", () => {
    const q = triageQueue(draft());
    expect(q.map((x) => `${x.key}:${x.kinds.join("+")}`)).toEqual([
      "p004.s01:number_mismatch+missing_citation",
      "p005.s01:flagged_sentence",
      "p002.s01:low_confidence",
      "p003.s02:low_confidence",
      "p003:term_not_locked",
    ]);
    expect(q[0]).toMatchObject({ blocking: true, flagIds: ["f-num", "f-cite"] });
    expect(q[3]).toMatchObject({ flagIds: [], messages: ["Confidence 40%"] });
  });

  it("a verified sentence leaves the queue even with low confidence; J and K wrap round", () => {
    const d = draft();
    d.content.paragraphs[2].sentences[1].status = "verified";
    const q = triageQueue(d);
    expect(q.some((x) => x.key === "p003.s02")).toBe(false);
    expect(stepQueue(q, undefined, 1)?.key).toBe("p004.s01");
    expect(stepQueue(q, undefined, -1)?.key).toBe("p003");
    expect(stepQueue(q, "p004.s01", -1)?.key).toBe("p003");
    expect(stepQueue(q, "p003", 1)?.key).toBe("p004.s01");
    expect(stepQueue([], "x", 1)).toBeUndefined();
  });

  it("diffs words, keeps spaces, and handles Devanagari", () => {
    expect(wordDiff("a b c", "a b c")).toEqual([{ op: "same", text: "a b c" }]);
    expect(wordDiff("the leaf makes food", "the green leaf makes sugar")).toEqual([
      { op: "same", text: "the " },
      { op: "ins", text: "green " },
      { op: "same", text: "leaf makes " },
      { op: "del", text: "food" },
      { op: "ins", text: "sugar" },
    ]);
    const d = wordDiff("पौधे भोजन बनाते हैं", "पौधे अपना भोजन बनाते हैं");
    expect(d.filter((x) => x.op === "ins").map((x) => x.text.trim())).toEqual(["अपना"]);
    expect(d.filter((x) => x.op !== "ins").map((x) => x.text).join("")).toBe("पौधे भोजन बनाते हैं");
    expect(wordDiff("", "new")).toEqual([{ op: "ins", text: "new" }]);
  });

  it("the lens gives every state an icon and words, not only a colour", () => {
    const s = draft().content.paragraphs[2].sentences[1];
    expect(lensOf(s)).toEqual({ tone: "low", icon: "◔", label: "lensLow", pct: 40 });
    expect(lensOf({ ...s, status: "verified" }).label).toBe("lensVerified");
    expect(lensOf({ ...s, status: "flagged" }).icon).toBe("⚑");
    expect(lensOf({ ...s, confidence: undefined }).label).toBe("lensDraft");
  });
});

describe("review canvas actions", () => {
  it("verifying settles the sentence's flags; F toggles a colleague flag", async () => {
    const { verifySentence, flagSentence } = await import("@/lib/web/review");
    const d = goldenDraft();
    d.flags = [
      { id: "a", kind: "number_mismatch", message: "x", sentenceId: "p002.s01" },
      { id: "b", kind: "low_confidence", message: "y", sentenceId: "p003.s01" },
    ];
    verifySentence(d, "p002.s01");
    expect(d.content.paragraphs[1].sentences[0].status).toBe("verified");
    expect(d.flags.map((f) => !!f.resolved)).toEqual([true, false]);
    flagSentence(d, "p003.s01");
    expect(d.content.paragraphs[2].sentences[0].status).toBe("flagged");
    flagSentence(d, "p003.s01");
    expect(d.content.paragraphs[2].sentences[0].status).toBe("draft");
  });
});
