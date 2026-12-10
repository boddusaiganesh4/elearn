import type { MindNode } from "@/lib/types";

/** Pure helpers behind the mind-map outline editor. The flat list (parentId + depth) is the stored form. */

type TreeNode = { node: MindNode; children: TreeNode[] };

export const MAX_DEPTH = 2;

function toTree(nodes: MindNode[]): TreeNode | null {
  const map = new Map<string, TreeNode>(nodes.map((n) => [n.id, { node: n, children: [] }]));
  let root: TreeNode | null = null;
  for (const n of nodes) {
    const t = map.get(n.id)!;
    const parent = n.parentId ? map.get(n.parentId) : null;
    if (parent) parent.children.push(t);
    else if (!root) root = t;
  }
  return root;
}

function flatten(root: TreeNode): MindNode[] {
  const out: MindNode[] = [];
  const walk = (t: TreeNode, parentId: string | null, depth: number) => {
    out.push({ ...t.node, parentId, depth });
    t.children.forEach((c) => walk(c, t.node.id, depth + 1));
  };
  walk(root, null, 0);
  return out;
}

function find(root: TreeNode, id: string, parent: TreeNode | null = null): { t: TreeNode; parent: TreeNode | null } | null {
  if (root.node.id === id) return { t: root, parent };
  for (const c of root.children) {
    const hit = find(c, id, root);
    if (hit) return hit;
  }
  return null;
}

const height = (t: TreeNode): number => 1 + Math.max(0, ...t.children.map(height));

function edit(nodes: MindNode[], fn: (root: TreeNode) => boolean): MindNode[] {
  const root = toTree(nodes);
  if (!root) return nodes;
  return fn(root) ? flatten(root) : nodes;
}

/** Make the node a child of its previous sibling. Not possible for the first sibling or beyond depth 2. */
export function indent(nodes: MindNode[], id: string): MindNode[] {
  return edit(nodes, (root) => {
    const hit = find(root, id);
    if (!hit?.parent || hit.parent.node.depth < 0) return false;
    const siblings = hit.parent.children;
    const i = siblings.indexOf(hit.t);
    if (i < 1) return false;
    const target = siblings[i - 1];
    const targetDepth = nodes.find((n) => n.id === target.node.id)!.depth;
    if (targetDepth + height(hit.t) > MAX_DEPTH) return false;
    siblings.splice(i, 1);
    target.children.push(hit.t);
    return true;
  });
}

/** Move the node up one level, directly after its old parent. The root and depth-1 chunks stay put. */
export function outdent(nodes: MindNode[], id: string): MindNode[] {
  return edit(nodes, (root) => {
    const hit = find(root, id);
    if (!hit?.parent) return false;
    const grand = find(root, hit.parent.node.id);
    if (!grand?.parent) return false; // parent is the root: node is a chunk already
    hit.parent.children.splice(hit.parent.children.indexOf(hit.t), 1);
    const at = grand.parent.children.indexOf(hit.parent);
    grand.parent.children.splice(at + 1, 0, hit.t);
    return true;
  });
}

export function move(nodes: MindNode[], id: string, direction: -1 | 1): MindNode[] {
  return edit(nodes, (root) => {
    const hit = find(root, id);
    if (!hit?.parent) return false;
    const s = hit.parent.children;
    const i = s.indexOf(hit.t);
    const j = i + direction;
    if (j < 0 || j >= s.length) return false;
    [s[i], s[j]] = [s[j], s[i]];
    return true;
  });
}

export function patchNode(nodes: MindNode[], id: string, patch: Partial<MindNode>): MindNode[] {
  return nodes.map((n) => (n.id === id ? { ...n, ...patch, id: n.id, parentId: n.parentId, depth: n.depth } : n));
}

export function removeNode(nodes: MindNode[], id: string): MindNode[] {
  const doomed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of nodes) if (n.parentId && doomed.has(n.parentId) && !doomed.has(n.id)) { doomed.add(n.id); grew = true; }
  }
  const root = nodes.find((n) => n.parentId === null);
  if (root && doomed.has(root.id)) return nodes;
  return nodes.filter((n) => !doomed.has(n.id));
}

export function addChild(nodes: MindNode[], parentId: string, id: string, label: string, paragraphIds: string[]): MindNode[] {
  const parent = nodes.find((n) => n.id === parentId);
  if (!parent || parent.depth >= MAX_DEPTH || nodes.some((n) => n.id === id)) return nodes;
  const lastDescendant = (() => {
    let idx = nodes.indexOf(parent);
    for (let i = idx + 1; i < nodes.length; i++) if (nodes[i].depth > parent.depth) idx = i; else break;
    return idx;
  })();
  const fresh: MindNode = { id, parentId, depth: parent.depth + 1, label, paragraphIds };
  return [...nodes.slice(0, lastDescendant + 1), fresh, ...nodes.slice(lastDescendant + 1)];
}

/** Problems that must block saving: nodes without citations, empty or over-long labels, not exactly one root. */
export function outlineProblems(nodes: MindNode[]): string[] {
  const out: string[] = [];
  if (nodes.filter((n) => n.parentId === null).length !== 1) out.push("The map needs exactly one root.");
  for (const n of nodes) {
    if (!n.label.trim()) out.push("Every node needs a label.");
    if (n.label.length > 60) out.push(`"${n.label.slice(0, 20)}…" is longer than 60 characters.`);
    if (!n.paragraphIds.length) out.push(`"${n.label || n.id}" needs at least one cited paragraph.`);
  }
  return out;
}

/** Markmap-style markdown for the preview. */
export function toMarkdown(nodes: MindNode[]): string {
  return nodes.map((n) => `${"  ".repeat(n.depth)}- ${n.label}`).join("\n");
}

/** Enter in the outline: a new node right after this one's subtree, under the same parent. Not for the root. */
export function addSibling(nodes: MindNode[], id: string, newId: string, label: string): MindNode[] {
  const at = nodes.find((n) => n.id === id);
  if (!at || at.parentId === null || nodes.some((n) => n.id === newId)) return nodes;
  return edit(nodes, (root) => {
    const hit = find(root, id);
    if (!hit?.parent) return false;
    const s = hit.parent.children;
    s.splice(s.indexOf(hit.t) + 1, 0, { node: { id: newId, parentId: at.parentId, depth: at.depth, label, paragraphIds: at.paragraphIds.slice(0, 1) }, children: [] });
    return true;
  });
}

/** Move a node (with its subtree) to be the last child of another node, if the depth limit allows and it is not its own descendant. */
export function reparent(nodes: MindNode[], id: string, newParentId: string): MindNode[] {
  return edit(nodes, (root) => {
    const hit = find(root, id);
    const target = find(root, newParentId);
    if (!hit?.parent || !target || id === newParentId || hit.parent.node.id === newParentId) return false;
    if (find(hit.t, newParentId)) return false; // into its own subtree
    const targetDepth = nodes.find((n) => n.id === newParentId)!.depth;
    if (targetDepth + height(hit.t) > MAX_DEPTH) return false;
    hit.parent.children.splice(hit.parent.children.indexOf(hit.t), 1);
    target.t.children.push(hit.t);
    return true;
  });
}

/** Can `id` be dropped onto `newParentId`? Same rules as reparent, without building the result twice in the UI. */
export const canReparent = (nodes: MindNode[], id: string, newParentId: string) => reparent(nodes, id, newParentId) !== nodes;

/** Accept a regenerated branch: the branch keeps its id and place; its fields and its cards are replaced. */
export function replaceBranch(nodes: MindNode[], branchId: string, proposal: MindNode[]): MindNode[] {
  const [head, ...cards] = proposal;
  const branch = nodes.find((n) => n.id === branchId);
  if (!branch || !head) return nodes;
  const without = branch.depth === 1 ? nodes.filter((n) => n.parentId !== branchId) : nodes;
  const fields = { label: head.label, paragraphIds: head.paragraphIds, definition: head.definition, example: head.example, termId: head.termId, examImportant: head.examImportant };
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<MindNode>;
  const patched = without.map((n) => (n.id === branchId ? { id: n.id, parentId: n.parentId, depth: n.depth, label: "", paragraphIds: [], ...clean } : n));
  const at = patched.findIndex((n) => n.id === branchId);
  const kids = cards.map((c) => ({ ...c, parentId: branchId, depth: branch.depth + 1 }));
  return [...patched.slice(0, at + 1), ...kids, ...patched.slice(at + 1)];
}

/** The node and its descendants in outline order, for showing a branch before and after regeneration. */
export function subtree(nodes: MindNode[], id: string): MindNode[] {
  const keep = new Set([id]);
  for (const n of nodes) if (n.parentId && keep.has(n.parentId)) keep.add(n.id);
  return nodes.filter((n) => keep.has(n.id));
}
