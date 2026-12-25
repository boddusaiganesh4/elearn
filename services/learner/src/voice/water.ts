/** The drawing behind the voice screens: colours, springs, the sea and the bubble. No state of the app is kept here. */
export type Rgb = [number, number, number] | number[];
export const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: Rgb, b: Rgb, f: number): Rgb => a.map((v, i) => v + (b[i] - v) * f);
export const css = (c: Rgb, a = 1): string => `rgba(${c.map(Math.round).join(",")},${a})`;
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export interface Colours {
  sky: Rgb;
  sea: Rgb;
  light: Rgb;
  accent: Rgb;
}

/** A value that moves to where it should be like something on a spring. */
export interface Spring {
  v: number;
  to: number;
  s: number;
  k: number;
  d: number;
}
export const spring = (v: number, k: number, d: number): Spring => ({ v, to: v, s: 0, k, d });
export function stepSprings(springs: Spring[], dt: number, still: boolean): void {
  for (const a of springs) {
    if (still) {
      a.v = a.to;
      a.s = 0;
      continue;
    }
    for (let i = 0; i < 4; i++) {
      a.s += (((a.to - a.v) * a.k - a.s * a.d) * dt) / 4;
      a.v += (a.s * dt) / 4;
    }
  }
}

export interface Wave {
  o: number;
  g: number;
  k: number;
  w: number;
  f: number;
  s: number;
  m: number;
}
export const BACK: Wave[] = [{ o: -30, g: 74, k: 13, w: 5.2, f: 0.8, s: 0.8, m: 0.2 }, { o: -16, g: 54, k: 17, w: 6.4, f: 1.15, s: -1, m: 0.46 }];
export const FRONT: Wave[] = [{ o: 0, g: 30, k: 14, w: 5, f: 1, s: 1.05, m: 0.74 }, { o: 17, g: 14, k: 11, w: 4.4, f: 0.75, s: -0.8, m: 1 }];
export const SEA = 300;
export const SURF = 170;

/** What the sea needs to know about this moment. */
export interface Moment {
  W: number;
  H: number;
  time: number;
  level: number;
  /** Where the sound comes from, from the left of the screen. */
  core: number;
  /** How loud it was over the last second and a half, newest first. */
  past: number[];
  /** Where the water stands, from the top of the screen. */
  water: number;
}

/** Loud moments start at the middle and travel outwards, so the sea shows the last second and a half of the voice. */
export function height(x: number, w: Wave, m: Moment): number {
  const d = Math.abs(x - m.core) / m.W;
  const at = Math.min(98, d * 110);
  const i = Math.floor(at);
  const l = m.past[i] + (m.past[i + 1] - m.past[i]) * (at - i);
  return Math.sin(x * 0.013 * w.f + m.time * w.s) * 6 + Math.sin(x * 0.026 * w.f - m.time * w.s * 0.7) * 3.5 + Math.cos(d * w.k - m.time * w.w) * l * w.g * Math.min(1, m.H / 900) * (1 - d * 0.7);
}

export function drawSea(cv: HTMLCanvasElement, waves: Wave[], ribbons: boolean, col: Colours, m: Moment): void {
  const g = cv.getContext("2d");
  if (!g) return;
  const { W } = m;
  // Fine lines on a phone; a wide screen has pixels enough, and four times as many would only make it slow.
  const fine = W > 900 ? 1 : 2;
  if (cv.width !== Math.round(W * fine)) {
    cv.width = Math.round(W * fine);
    cv.height = SEA * fine;
    cv.style.width = `${W}px`;
    cv.style.height = `${SEA}px`;
  }
  g.setTransform(fine, 0, 0, fine, 0, 0);
  g.clearRect(0, 0, W, SEA);
  cv.style.transform = `translateY(${m.water - SURF}px)`;
  const gap = W > 900 ? 9 : 6;
  const trace = (w: Wave) => {
    for (let x = 0; x <= W + gap; x += gap) g.lineTo(x, SURF + w.o - height(x, w, m));
  };
  for (const w of waves) {
    g.beginPath();
    g.moveTo(0, SEA);
    trace(w);
    g.lineTo(W + gap, SEA);
    g.closePath();
    g.fillStyle = css(mix(col.sky, col.sea, w.m));
    g.fill();
    g.beginPath();
    trace(w);
    g.lineWidth = 2;
    g.strokeStyle = css(col.light, w.m === 1 ? 0.16 : 0.5);
    g.stroke();
  }
  if (!ribbons) return;
  for (let r = 0; r < 4; r++) {
    g.beginPath();
    trace({ o: -40 + r * 8, g: 104 - r * 14, k: 12 + r * 1.7, w: 5 + r * 0.7, f: 1 + r * 0.22, s: (r % 2 ? -1 : 1) * (1 + r * 0.2), m: 0 });
    g.lineWidth = r === 1 ? 3 : 1.6;
    g.strokeStyle = css(r === 1 ? col.accent : col.light, (r === 1 ? 0.35 : 0.16) + Math.min(0.6, m.level * 0.8));
    g.stroke();
  }
}

export interface BubbleLook {
  /** Its size on the screen: it is drawn finer when it is big. */
  size: number;
  time: number;
  level: number;
  /** From 0 to 1: thinking, listening, speaking. */
  busy: number;
  lift: number;
  speaking: boolean;
  idle: boolean;
}

export function drawBubble(cv: HTMLCanvasElement, { size, time, level, busy, lift, speaking, idle }: BubbleLook): void {
  const g = cv.getContext("2d");
  if (!g) return;
  const R = 88;
  const C = 120;
  const fine = size > 230 ? 4 : 2;
  if (cv.width !== 240 * fine) cv.width = cv.height = 240 * fine;
  g.setTransform(fine, 0, 0, fine, 0, 0);
  g.clearRect(0, 0, 240, 240);
  const wob = (0.01 + level * 0.026 + busy * 0.014) * (fine === 4 ? 0.5 : 1);
  const shape = (r: number, k = 1) => {
    g.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rr = r * (1 + k * wob * (Math.sin(a * 3 + time * 2.1) + 0.6 * Math.sin(a * 5 - time * 2.9)));
      g.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr);
    }
    g.closePath();
  };
  for (let i = 3; i > 0; i--) {
    const s = lift * (0.4 + level) + (speaking ? level * 0.8 : 0);
    if (s <= 0.02) continue;
    shape(R + 3 + i * 8 * Math.min(1, s * 1.1), 1 + i * 0.5);
    g.fillStyle = `rgba(255,255,255,${0.13 * Math.min(1, s * 1.5)})`;
    g.fill();
  }
  shape(R + 5);
  g.fillStyle = "#fff";
  g.fill();
  shape(R);
  const f = g.createRadialGradient(88, 78, 8, C, C, R * 1.15);
  f.addColorStop(0, "#6db4ff");
  f.addColorStop(0.5, "#0b57d0");
  f.addColorStop(1, "#052a78");
  g.fillStyle = f;
  g.fill();
  g.save();
  g.clip();
  if (busy > 0.02) {
    g.translate(C, C);
    g.rotate(time * 1.6 * busy);
    g.translate(-C, -C);
  }
  const fill = C + 34 - level * 26 - lift * 14;
  const layers: [string, number, number, number][] = [["rgba(92,208,255,.42)", -13, 1.5, 0.03], ["rgba(255,210,87,.95)", -2, -1.9, 0.037], ["rgba(20,120,235,1)", 4, -1.9, 0.037], ["rgba(9,58,160,1)", 24, 1.2, 0.026]];
  layers.forEach(([colour, o, s, k], i) => {
    g.beginPath();
    g.moveTo(0, 240);
    for (let x = 0; x <= 240; x += 6) g.lineTo(x, fill + o + Math.sin(x * k + time * s * 1.7) * (6 + level * 20 + busy * 8) * (i === 3 ? 0.6 : 1));
    g.lineTo(240, 240);
    g.fillStyle = colour;
    g.fill();
  });
  g.restore();
  // Five bars that follow the voice; while thinking they gather into dots going round.
  g.strokeStyle = "#fff";
  g.lineWidth = 10;
  g.lineCap = "round";
  [0.34, 0.66, 1, 0.66, 0.34].forEach((h, i) => {
    const beat = idle ? 0.5 + 0.07 * Math.sin(time * 2 + i) : 0.3 + level * (0.8 + 0.35 * Math.sin(time * 11 + i * 1.9));
    const len = h * 58 * beat * (1 - busy);
    const a = (i / 5) * Math.PI * 2 + time * 3.4;
    const x = (C - 36 + i * 18) * (1 - busy) + (C + Math.cos(a) * 34) * busy;
    const y = C * (1 - busy) + (C + Math.sin(a) * 34) * busy;
    g.beginPath();
    g.moveTo(x, y - len);
    g.lineTo(x, y + len + 0.01);
    g.stroke();
  });
  g.beginPath();
  g.arc(C, C, R - 13, Math.PI * 1.1, Math.PI * 1.42);
  g.lineWidth = 7;
  g.strokeStyle = "rgba(255,255,255,.55)";
  g.stroke();
}
