import type { Snapshot } from "./MindCanvas";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Greedy word wrap with an approximate glyph width; good enough for a picture of the map. */
function wrap(text: string, maxWidth: number, charWidth = 7.6): string[] {
  const max = Math.max(6, Math.floor(maxWidth / charWidth));
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (!line) line = w;
    else if ((line + " " + w).length <= max) line += " " + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** A standalone SVG of the map as currently expanded (what the learner sees, without the screen's pan and zoom). */
export function snapshotToSvg(s: Snapshot, pad = 24): string {
  const { box, colors } = s;
  const w = Math.ceil(box.w + pad * 2), h = Math.ceil(box.h + pad * 2);
  const ox = pad - box.x, oy = pad - box.y;
  const edges = s.edges.map((e) => `<path d="${e.d}" fill="none" stroke="${esc(e.color)}" stroke-width="2" stroke-opacity="0.7"/>`).join("");
  const nodes = s.nodes
    .map((n) => {
      const lines = wrap(n.label, n.w - 40);
      const lh = 17;
      const top = n.y + n.h / 2 - ((lines.length - 1) * lh) / 2 + 5;
      const text = lines.map((l, i) => `<tspan x="${n.x + 14}" y="${(top + i * lh).toFixed(1)}">${esc(l)}</tspan>`).join("");
      const fill = n.root ? esc(n.color) : esc(colors.surface || "#fff");
      const ink = n.root ? esc(colors.surface || "#fff") : esc(colors.text || "#1f1f1f");
      return `<g><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" fill="${fill}" stroke="${esc(n.color)}" stroke-width="2"/><text font-family="Noto Sans, Noto Sans Devanagari, sans-serif" font-size="14" font-weight="${n.root ? 700 : 500}" fill="${ink}">${text}</text></g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${esc(colors.bg || "#fff")}"/><g transform="translate(${ox} ${oy})">${edges}${nodes}</g></svg>`;
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves a PNG (2x) of the map; falls back to the SVG if the browser cannot rasterise it. Works offline. */
export async function downloadMapImage(s: Snapshot | undefined, chapterId: string): Promise<void> {
  if (!s || !s.nodes.length) return;
  const svg = snapshotToSvg(s);
  const svgBlob = new Blob([svg], { type: "image/svg+xml" });
  try {
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image"));
      img.src = url;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("png");
    save(png, `mind-map-${chapterId}.png`);
  } catch {
    save(svgBlob, `mind-map-${chapterId}.svg`);
  }
}
