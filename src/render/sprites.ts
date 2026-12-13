// All art is drawn in code from the theme's style data and cached on small
// canvases. No image files: a new theme is a new palette and a few options.

import type { EnemyKind } from '../sim/types';
import type { CreatureStyle, DecorSpec, Theme, UnitStyle, WeaponSkin } from '../themes/theme';

export interface Sprite {
  img: HTMLCanvasElement;
  /** White silhouette, shown for a moment when the thing is hit. */
  flash: HTMLCanvasElement | null;
  /** Size and anchor (feet position) in world units. */
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export interface SpriteSet {
  unit: Sprite[][];
  enemy: Record<EnemyKind, Sprite[]>;
  crate: Sprite;
  barrel: Sprite;
  decor: Sprite[][];
}

const RES = 88; // pixels per world unit
const INK = '#1c1e26';
const LW = 0.05;
const TAU = Math.PI * 2;
export const FRAMES = 4;

type G = CanvasRenderingContext2D;

function make(w: number, h: number, ax: number, ay: number, draw: (g: G) => void, flash = false): Sprite {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * RES);
  c.height = Math.ceil(h * RES);
  const g = c.getContext('2d')!;
  g.scale(RES, RES);
  g.translate(ax, ay);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = LW;
  draw(g);
  let f: HTMLCanvasElement | null = null;
  if (flash) {
    f = document.createElement('canvas');
    f.width = c.width;
    f.height = c.height;
    const fg = f.getContext('2d')!;
    fg.drawImage(c, 0, 0);
    fg.globalCompositeOperation = 'source-atop';
    fg.fillStyle = '#ffffff';
    fg.fillRect(0, 0, f.width, f.height);
  }
  return { img: c, flash: f, w, h, ax, ay };
}

function fillStroke(g: G, fill: string): void {
  g.fillStyle = fill;
  g.fill();
  g.stroke();
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, stroke = true): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (stroke) g.stroke();
}
function circle(g: G, x: number, y: number, r: number, fill: string, stroke = true): void {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (stroke) g.stroke();
}
function poly(g: G, pts: number[], fill: string, stroke = true): void {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) g.stroke();
}
function shadow(g: G, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.fillStyle = 'rgba(0,0,0,0.26)';
  g.fill();
}

/** A unit seen from behind, weapon pointing up the road. */
function drawUnit(g: G, st: UnitStyle, wp: WeaponSkin, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.04;
  shadow(g, 0.4, 0.14);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.11;
    rr(g, side * 0.13 - 0.09, -0.4, 0.18, 0.4 - lift, 0.05, st.clothDark);
    rr(g, side * 0.13 - 0.1, -0.12 - lift, 0.2, 0.12, 0.04, '#2a2620');
  }
  g.save();
  g.translate(0, -bob);
  // Weapon first, so the shoulder overlaps it.
  if (st.weapon === 'gun') {
    rr(g, 0.26, -0.98 - wp.len, 0.1, wp.len + 0.24, 0.03, wp.color);
    rr(g, 0.25, -0.98 - wp.len, 0.12, 0.1, 0.02, wp.tip);
  } else {
    rr(g, 0.29, -0.86 - wp.len, 0.06, wp.len + 0.5, 0.02, wp.color);
    g.save();
    g.shadowColor = wp.tip;
    g.shadowBlur = 10;
    circle(g, 0.32, -0.9 - wp.len, 0.11, wp.tip);
    g.restore();
  }
  if (st.body === 'robe') {
    poly(g, [-0.24, -0.98, 0.24, -0.98, 0.37, -0.14, -0.37, -0.14], st.cloth);
    poly(g, [-0.12, -0.96, 0.12, -0.96, 0.2, -0.18, -0.2, -0.18], st.pack, false);
    rr(g, -0.38, -0.2, 0.76, 0.08, 0.03, st.clothDark);
  } else {
    rr(g, -0.27, -0.98, 0.54, 0.66, 0.14, st.cloth);
    rr(g, -0.27, -0.46, 0.54, 0.09, 0.03, st.clothDark);
    rr(g, -0.17, -0.92, 0.34, 0.42, 0.08, st.pack);
    rr(g, -0.11, -0.84, 0.22, 0.1, 0.03, st.clothDark, false);
  }
  rr(g, -0.39, -0.94, 0.14, 0.44 + sw * 0.03, 0.07, st.clothDark);
  rr(g, 0.25, -0.98, 0.14, 0.34, 0.07, st.clothDark);
  // Head
  circle(g, 0, -1.15, 0.23, st.skin);
  if (st.head === 'hat') {
    poly(g, [-0.2, -1.22, 0.2, -1.22, 0.07, -1.8], st.headColor);
    g.beginPath();
    g.ellipse(0, -1.22, 0.34, 0.1, 0, 0, TAU);
    fillStroke(g, st.headColor);
    rr(g, -0.19, -1.32, 0.38, 0.07, 0.02, st.headAccent, false);
  } else {
    g.beginPath();
    g.arc(0, -1.15, 0.26, Math.PI * 0.1, Math.PI * 0.9, true);
    g.closePath();
    fillStroke(g, st.headColor);
    g.beginPath();
    g.arc(0, -1.15, 0.17, Math.PI * 1.15, Math.PI * 1.55);
    g.strokeStyle = st.headAccent;
    g.stroke();
    g.strokeStyle = INK;
    if (st.head === 'cap') rr(g, -0.2, -1.42, 0.4, 0.08, 0.03, st.headAccent);
  }
  g.restore();
}

/** An enemy seen from the front, coming down the road. */
function drawCreature(g: G, st: CreatureStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.04;
  g.scale(st.size, st.size);
  g.lineWidth = Math.max(LW / st.size, 0.022);
  const bw = 0.31 * st.wide;
  shadow(g, 0.42 * st.wide, 0.14);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.1;
    rr(g, side * 0.15 * st.wide - 0.09, -0.34, 0.18, 0.34 - lift, 0.06, st.dark);
  }
  g.save();
  g.translate(0, -bob);
  // Arms reach forward; they swing opposite to the legs.
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * (bw + 0.02), -0.82);
    g.rotate(-side * (0.35 + sw * side * 0.25));
    rr(g, -0.075, 0, 0.15, 0.46, 0.07, st.body);
    circle(g, 0, 0.48, 0.09, st.dark);
    g.restore();
  }
  if (st.spikes) {
    for (const side of [-1, 1]) {
      poly(g, [side * (bw - 0.12), -0.9, side * (bw + 0.16), -1.12, side * (bw + 0.04), -0.8], st.spikes);
    }
  }
  rr(g, -bw, -0.94, bw * 2, 0.68, 0.22, st.body);
  g.beginPath();
  g.ellipse(0, -0.52, bw * 0.62, 0.2, 0, 0, TAU);
  g.fillStyle = st.belly;
  g.fill();
  if (st.rags) {
    const pts = [-bw, -0.44, bw, -0.44, bw, -0.3];
    const teeth = 5;
    for (let i = teeth; i >= 0; i--) {
      pts.push(-bw + (2 * bw * i) / teeth, i % 2 === 0 ? -0.3 : -0.2);
    }
    poly(g, pts, st.rags);
  }
  if (st.bomb) {
    circle(g, 0, -0.5, 0.21, st.bomb);
    circle(g, -0.07, -0.57, 0.05, 'rgba(255,255,255,0.35)', false);
    g.beginPath();
    g.moveTo(0.1, -0.68);
    g.quadraticCurveTo(0.22, -0.82, 0.14, -0.9);
    g.stroke();
    g.save();
    g.shadowColor = '#ffb629';
    g.shadowBlur = 12;
    circle(g, 0.14, -0.92, 0.06 + (frame % 2) * 0.02, frame % 2 ? '#fff3a0' : '#ff8a2e', false);
    g.restore();
  }
  // Head
  const hy = -1.14;
  if (st.ears) {
    for (const side of [-1, 1]) poly(g, [side * 0.22, hy - 0.1, side * 0.52, hy - 0.2, side * 0.24, hy + 0.08], st.body);
  }
  if (st.horns) {
    for (const side of [-1, 1]) poly(g, [side * 0.22, hy - 0.16, side * 0.4, hy - 0.52, side * 0.06, hy - 0.25], st.horns);
  }
  circle(g, 0, hy, 0.28, st.body);
  if (st.crown) {
    poly(g, [-0.2, hy - 0.2, -0.22, hy - 0.42, -0.1, hy - 0.32, 0, hy - 0.46, 0.1, hy - 0.32, 0.22, hy - 0.42, 0.2, hy - 0.2], st.crown);
  }
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(side * 0.11, hy - 0.02, 0.075, 0.085, 0, 0, TAU);
    fillStroke(g, st.eye);
    circle(g, side * 0.1, hy, 0.03, INK, false);
    g.beginPath();
    g.moveTo(side * 0.21, hy - 0.16);
    g.lineTo(side * 0.04, hy - 0.08);
    g.save();
    g.lineWidth *= 1.6;
    g.stroke();
    g.restore();
  }
  g.beginPath();
  g.ellipse(0, hy + 0.15, 0.11, 0.055, 0, 0, TAU);
  fillStroke(g, '#3a1218');
  if (st.tusks) {
    for (const side of [-1, 1]) poly(g, [side * 0.1, hy + 0.17, side * 0.085, hy + 0.04, side * 0.03, hy + 0.16], '#f4efe0');
  }
  g.restore();
}

function drawCrate(g: G, t: Theme['crate']): void {
  shadow(g, 0.95, 0.2);
  if (t.kind === 'chest') {
    rr(g, -0.8, -0.72, 1.6, 0.72, 0.06, t.c1);
    g.beginPath();
    g.moveTo(-0.8, -0.72);
    g.quadraticCurveTo(-0.8, -1.25, 0, -1.25);
    g.quadraticCurveTo(0.8, -1.25, 0.8, -0.72);
    g.closePath();
    fillStroke(g, t.c2);
    for (const x of [-0.5, 0.5]) rr(g, x - 0.07, -1.2, 0.14, 1.2, 0.02, t.c3);
    rr(g, -0.8, -0.78, 1.6, 0.1, 0.02, t.c3);
    rr(g, -0.12, -0.86, 0.24, 0.3, 0.05, t.c3);
    circle(g, 0, -0.7, 0.04, INK, false);
  } else {
    rr(g, -0.8, -1.15, 1.6, 1.15, 0.08, t.c1);
    for (const y of [-0.78, -0.4]) {
      g.beginPath();
      g.moveTo(-0.8, y);
      g.lineTo(0.8, y);
      g.stroke();
    }
    for (const x of [-0.8, 0.62]) {
      rr(g, x, -1.15, 0.18, 0.18, 0.03, t.c2);
      rr(g, x, -0.18, 0.18, 0.18, 0.03, t.c2);
    }
    // Star emblem
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.27 : 0.11;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(Math.cos(a) * r, -0.59 + Math.sin(a) * r);
    }
    poly(g, pts, t.c3);
  }
}

function drawBarrel(g: G, t: Theme['barrel']): void {
  shadow(g, 0.5, 0.15);
  if (t.kind === 'potion') {
    g.save();
    g.shadowColor = t.c1;
    g.shadowBlur = 14;
    circle(g, 0, -0.48, 0.46, t.c1);
    g.restore();
    g.beginPath();
    g.arc(0, -0.48, 0.34, Math.PI * 0.1, Math.PI * 0.9);
    g.closePath();
    g.fillStyle = t.c2;
    g.fill();
    rr(g, -0.14, -1.14, 0.28, 0.3, 0.04, t.c1);
    rr(g, -0.17, -1.24, 0.34, 0.13, 0.04, '#9a6b3a');
    circle(g, -0.16, -0.62, 0.08, 'rgba(255,255,255,0.55)', false);
    circle(g, 0.12, -0.4, 0.05, t.c3, false);
    circle(g, -0.04, -0.3, 0.035, t.c3, false);
  } else {
    rr(g, -0.42, -1.1, 0.84, 1.1, 0.16, t.c1);
    for (const y of [-0.9, -0.3]) rr(g, -0.44, y, 0.88, 0.1, 0.03, t.c2);
    poly(g, [0, -0.82, 0.2, -0.46, -0.2, -0.46], t.c3);
    rr(g, -0.025, -0.72, 0.05, 0.14, 0.01, INK, false);
    circle(g, 0, -0.52, 0.03, INK, false);
    rr(g, -0.32, -1.0, 0.1, 0.8, 0.05, 'rgba(255,255,255,0.22)', false);
  }
}

function drawDecor(g: G, d: DecorSpec): void {
  const h = d.h;
  shadow(g, h * 0.3, h * 0.07);
  switch (d.t) {
    case 'pine':
      rr(g, -0.1, -h * 0.22, 0.2, h * 0.22, 0.03, d.c2);
      for (let i = 0; i < 3; i++) {
        const y0 = -h * (0.16 + i * 0.26);
        const wd = h * (0.3 - i * 0.07);
        poly(g, [-wd, y0, wd, y0, 0, y0 - h * 0.36], d.c1);
      }
      break;
    case 'tree':
      rr(g, -0.12, -h * 0.45, 0.24, h * 0.45, 0.04, d.c2);
      circle(g, -h * 0.16, -h * 0.58, h * 0.2, d.c1);
      circle(g, h * 0.16, -h * 0.58, h * 0.2, d.c1);
      circle(g, 0, -h * 0.74, h * 0.24, d.c1);
      circle(g, -h * 0.06, -h * 0.8, h * 0.07, 'rgba(255,255,255,0.18)', false);
      break;
    case 'rock':
      poly(g, [-h * 0.6, 0, -h * 0.45, -h * 0.6, -h * 0.05, -h, h * 0.4, -h * 0.75, h * 0.62, 0], d.c1);
      poly(g, [-h * 0.05, -h, h * 0.4, -h * 0.75, h * 0.1, -h * 0.45], d.c2, false);
      break;
    case 'cactus':
      rr(g, -h * 0.34, -h * 0.62, h * 0.12, h * 0.3, h * 0.06, d.c1);
      rr(g, -h * 0.34, -h * 0.4, h * 0.3, h * 0.1, h * 0.05, d.c1);
      rr(g, h * 0.2, -h * 0.78, h * 0.12, h * 0.34, h * 0.06, d.c1);
      rr(g, h * 0.05, -h * 0.54, h * 0.27, h * 0.1, h * 0.05, d.c1);
      rr(g, -h * 0.1, -h, h * 0.2, h, h * 0.1, d.c1);
      rr(g, -h * 0.025, -h * 0.92, h * 0.05, h * 0.84, h * 0.02, d.c2, false);
      break;
    case 'bush':
      circle(g, -h * 0.4, -h * 0.35, h * 0.38, d.c1);
      circle(g, h * 0.4, -h * 0.35, h * 0.38, d.c1);
      circle(g, 0, -h * 0.55, h * 0.48, d.c1);
      circle(g, -h * 0.1, -h * 0.6, h * 0.12, d.c2, false);
      break;
    case 'mushroom':
      rr(g, -h * 0.1, -h * 0.55, h * 0.2, h * 0.55, h * 0.06, d.c2);
      g.beginPath();
      g.arc(0, -h * 0.5, h * 0.42, Math.PI, 0);
      g.closePath();
      fillStroke(g, d.c1);
      circle(g, -h * 0.18, -h * 0.68, h * 0.07, d.c2, false);
      circle(g, h * 0.14, -h * 0.76, h * 0.05, d.c2, false);
      circle(g, h * 0.24, -h * 0.6, h * 0.04, d.c2, false);
      break;
    case 'crystal':
      g.save();
      g.shadowColor = d.c1;
      g.shadowBlur = 12;
      poly(g, [-h * 0.34, 0, -h * 0.42, -h * 0.5, -h * 0.26, -h * 0.66, -h * 0.12, -h * 0.4, -h * 0.1, 0], d.c2);
      poly(g, [h * 0.08, 0, h * 0.14, -h * 0.5, h * 0.3, -h * 0.72, h * 0.42, -h * 0.44, h * 0.36, 0], d.c2);
      poly(g, [-h * 0.16, 0, -h * 0.2, -h * 0.72, 0, -h, h * 0.18, -h * 0.7, h * 0.16, 0], d.c1);
      g.restore();
      poly(g, [0, -h, h * 0.18, -h * 0.7, h * 0.02, -h * 0.6], 'rgba(255,255,255,0.35)', false);
      break;
    case 'ruin':
      rr(g, -h * 0.34, -h * 0.5, h * 0.3, h * 0.5, 0.03, d.c1);
      poly(g, [0, 0, 0, -h, h * 0.12, -h * 0.9, h * 0.2, -h * 0.96, h * 0.3, -h * 0.78, h * 0.3, 0], d.c1);
      for (let i = 1; i < 5; i++) {
        g.beginPath();
        g.moveTo(0, -h * 0.18 * i);
        g.lineTo(h * 0.3, -h * 0.18 * i);
        g.strokeStyle = d.c2;
        g.stroke();
        g.strokeStyle = INK;
      }
      break;
  }
}

export function buildSprites(theme: Theme): SpriteSet {
  const unit: Sprite[][] = theme.weapons.map((wp) => {
    const frames: Sprite[] = [];
    for (let f = 0; f < FRAMES; f++) frames.push(make(1.1, 2.3, 0.55, 2.1, (g) => drawUnit(g, theme.unit, wp, f)));
    return frames;
  });
  const enemy = {} as Record<EnemyKind, Sprite[]>;
  for (const kind of Object.keys(theme.enemies) as EnemyKind[]) {
    const st = theme.enemies[kind];
    const w = (0.62 * st.wide + 0.75) * st.size * 1.25;
    const h = 2.0 * st.size;
    const frames: Sprite[] = [];
    for (let f = 0; f < FRAMES; f++) frames.push(make(w, h, w / 2, h - 0.18 * st.size, (g) => drawCreature(g, st, f), true));
    enemy[kind] = frames;
  }
  const crate = make(2.1, 1.6, 1.05, 1.36, (g) => drawCrate(g, theme.crate), true);
  const barrel = make(1.3, 1.6, 0.65, 1.38, (g) => drawBarrel(g, theme.barrel), true);
  const decor = theme.biomes.map((b) => b.decor.map((d) => make(d.h * 1.4 + 0.4, d.h + 0.4, d.h * 0.7 + 0.2, d.h + 0.2, (g) => drawDecor(g, d))));
  return { unit, enemy, crate, barrel, decor };
}
