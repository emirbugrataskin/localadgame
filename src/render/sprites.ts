// All art is drawn in code from the theme's style data and cached on small
// canvases. No image files: a new theme is a new palette and a few options.

import type { EnemyKind } from '../sim/types';
import type { CreatureStyle, DecorSpec, GuardStyle, Theme, UnitStyle, WeaponSkin } from '../themes/theme';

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
  guard: Sprite[];
  crate: Sprite;
  cage: Sprite;
  barrel: Sprite;
  /** One two-unit-wide piece of the defense wall. */
  barricade: Sprite;
  decor: Sprite[][];
}

const RES = 88; // pixels per world unit
const INK = '#1c1e26';
const LW = 0.05;
const TAU = Math.PI * 2;
export const FRAMES = 4;

type G = CanvasRenderingContext2D;

const PAD = 0.07; // room around every sprite for its outer contour
const CONTOUR = 2.6; // pixels

/**
 * Draws a sprite, then gives it the house look: a soft top-left light, and a
 * heavy outer contour around the solid parts (inner lines stay thin).
 */
function make(w: number, h: number, ax: number, ay: number, draw: (g: G) => void, flash = false): Sprite {
  w += PAD * 2;
  h += PAD * 2;
  ax += PAD;
  ay += PAD;
  const raw = document.createElement('canvas');
  raw.width = Math.ceil(w * RES);
  raw.height = Math.ceil(h * RES);
  const g = raw.getContext('2d', { willReadFrequently: true })!;
  g.save();
  g.scale(RES, RES);
  g.translate(ax, ay);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = LW;
  draw(g);
  g.restore();

  // Solid silhouette: glows and ground shadows are left out of the contour.
  const sil = document.createElement('canvas');
  sil.width = raw.width;
  sil.height = raw.height;
  const sg = sil.getContext('2d')!;
  const px = g.getImageData(0, 0, raw.width, raw.height);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const on = d[i + 3] > 150;
    d[i] = 28; d[i + 1] = 30; d[i + 2] = 38; d[i + 3] = on ? 255 : 0;
  }
  sg.putImageData(px, 0, 0);

  // Light from the top left, only where the sprite already has paint.
  g.globalCompositeOperation = 'source-atop';
  const lit = g.createLinearGradient(0, 0, raw.width, raw.height);
  lit.addColorStop(0, 'rgba(255,255,255,0.16)');
  lit.addColorStop(0.45, 'rgba(255,255,255,0)');
  lit.addColorStop(1, 'rgba(10,12,30,0.26)');
  g.fillStyle = lit;
  g.fillRect(0, 0, raw.width, raw.height);
  g.globalCompositeOperation = 'source-over';

  const c = document.createElement('canvas');
  c.width = raw.width;
  c.height = raw.height;
  const cg = c.getContext('2d')!;
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * TAU;
    cg.drawImage(sil, Math.cos(t) * CONTOUR, Math.sin(t) * CONTOUR);
  }
  cg.drawImage(raw, 0, 0);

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

function glow(g: G, color: string, blur: number, draw: () => void): void {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur;
  draw();
  g.restore();
}
function line(g: G, pts: number[], color = INK, width = 1): void {
  g.save();
  g.strokeStyle = color;
  g.lineWidth *= width;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
  g.restore();
}
const BONE = '#f4efe0';
const MAW = '#3a1218';

/** Goblins and ogres: big head, long ears, arms spread wide. Seen from the front. */
function drawGoblin(g: G, st: CreatureStyle, frame: number): void {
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
    if (st.club && side === 1) {
      rr(g, -0.07, 0.2, 0.14, 0.62, 0.05, st.club);
      g.beginPath();
      g.ellipse(0, 0.86, 0.16, 0.2, 0, 0, TAU);
      fillStroke(g, st.club);
      for (const k of [-1, 1]) poly(g, [k * 0.13, 0.8, k * 0.26, 0.86, k * 0.13, 0.92], BONE);
    }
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

/** The shambling dead: torn shirt, tilted head, both arms stretched at you. */
function drawZombie(g: G, st: CreatureStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.04;
  g.scale(st.size, st.size);
  g.lineWidth = Math.max(LW / st.size, 0.022);
  const bw = 0.29 * st.wide;
  const cloth = st.cloth ?? st.dark;
  const suit = !!st.mask;
  shadow(g, 0.42 * st.wide, 0.14);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.09;
    rr(g, side * 0.14 * st.wide - 0.09, -0.38, 0.18, 0.38 - lift, 0.05, suit ? cloth : st.dark);
    rr(g, side * 0.14 * st.wide - 0.11, -0.1 - lift, 0.22, 0.1, 0.04, '#2a2620');
  }
  g.save();
  g.translate(0, -bob);
  g.rotate(0.05 * sw);
  if (suit) {
    rr(g, -bw, -0.97, bw * 2, 0.68, 0.16, cloth);
    rr(g, -bw, -0.46, bw * 2, 0.08, 0.03, st.dark);
  } else {
    // Bare skin first, then what is left of the shirt.
    rr(g, -bw, -0.97, bw * 2, 0.67, 0.12, st.body);
    const hem = [-bw, -0.97, bw, -0.97, bw, -0.52];
    for (let i = 5; i >= 0; i--) hem.push(-bw + (2 * bw * i) / 5, i % 2 === 0 ? -0.52 : -0.4);
    poly(g, hem, cloth);
    circle(g, bw * 0.35, -0.72, 0.07, st.dark, false);
    line(g, [-bw * 0.5, -0.94, -bw * 0.2, -0.7, -bw * 0.45, -0.58]);
  }
  if (st.bomb) {
    // Gas canister strapped to the chest.
    rr(g, -0.14, -0.92, 0.28, 0.46, 0.09, st.bomb);
    rr(g, -0.15, -0.8, 0.3, 0.06, 0.02, st.dark);
    poly(g, [0, -0.7, 0.08, -0.56, -0.08, -0.56], '#ffd23d');
    glow(g, '#b6ff5a', 12, () => circle(g, 0, -0.96, 0.05 + (frame % 2) * 0.02, frame % 2 ? '#eaffb0' : '#8fe04a', false));
  }
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * (bw + 0.01), -0.87);
    g.rotate(side * (0.46 + sw * side * 0.1));
    rr(g, -0.07, 0, 0.14, 0.4, 0.06, suit ? cloth : st.body);
    circle(g, 0, 0.44, 0.1, suit ? st.dark : st.body);
    if (!suit) for (const k of [-1, 0, 1]) line(g, [k * 0.05, 0.5, k * 0.075, 0.61]);
    g.restore();
  }
  g.save();
  g.translate(0.03, -1.14);
  g.rotate(0.16 + 0.04 * sw);
  if (suit) {
    circle(g, 0, 0, 0.27, cloth);
    rr(g, -0.18, -0.13, 0.36, 0.2, 0.08, st.mask!);
    rr(g, -0.14, -0.1, 0.12, 0.05, 0.02, 'rgba(255,255,255,0.4)', false);
    circle(g, 0, 0.14, 0.085, st.dark);
    for (const side of [-1, 1]) circle(g, side * 0.15, 0.14, 0.055, '#3a3f48');
  } else {
    g.beginPath();
    g.ellipse(0, 0, 0.25, 0.28, 0, 0, TAU);
    fillStroke(g, st.body);
    if (st.hair) poly(g, [-0.23, -0.12, -0.12, -0.33, -0.03, -0.2, 0.08, -0.35, 0.21, -0.14, 0.1, -0.2, -0.1, -0.18], st.hair);
    circle(g, -0.1, -0.02, 0.09, st.dark, false);
    circle(g, 0.11, -0.03, 0.07, st.dark, false);
    circle(g, -0.1, -0.02, 0.062, st.eye);
    circle(g, 0.11, -0.03, 0.042, st.eye);
    circle(g, -0.09, -0.02, 0.018, INK, false);
    poly(g, [-0.12, 0.1, 0.13, 0.08, 0.1, 0.21, -0.08, 0.22], MAW);
    for (const x of [-0.08, -0.01, 0.06]) rr(g, x, 0.095, 0.04, 0.045, 0.005, BONE, false);
  }
  g.restore();
  g.restore();
}

/** A four-legged runner, head low, coming straight at you. May carry a rider. */
function drawHound(g: G, st: CreatureStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.05;
  g.scale(st.size, st.size);
  g.lineWidth = Math.max(LW / st.size, 0.022);
  const wd = st.wide;
  shadow(g, 0.6 * wd, 0.14);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, -side * sw) * 0.1;
    rr(g, side * 0.36 * wd - 0.07, -0.44, 0.14, 0.44 - lift, 0.05, st.dark);
  }
  g.save();
  g.translate(0, -bob);
  g.beginPath();
  g.ellipse(0, -0.64, 0.46 * wd, 0.3, 0, 0, TAU);
  fillStroke(g, st.dark);
  if (st.spikes) {
    for (const i of [-1, 0, 1]) poly(g, [i * 0.15 - 0.06, -0.88, i * 0.15, -1.08 - (i === 0 ? 0.07 : 0), i * 0.15 + 0.06, -0.88], st.spikes);
  }
  if (st.rider) {
    rr(g, -0.15, -1.3, 0.3, 0.42, 0.1, st.rider);
    for (const side of [-1, 1]) poly(g, [side * 0.13, -1.5, side * 0.36, -1.58, side * 0.15, -1.38], st.rider);
    circle(g, 0, -1.44, 0.18, st.rider);
    for (const side of [-1, 1]) circle(g, side * 0.07, -1.45, 0.035, '#ffef5c', false);
    line(g, [-0.07, -1.37, 0.07, -1.37]);
    // Spear
    rr(g, 0.26, -1.86, 0.045, 0.9, 0.02, '#6b4a2b');
    poly(g, [0.2, -1.84, 0.2825, -2.02, 0.365, -1.84], '#c9d0d8');
  }
  g.beginPath();
  g.ellipse(0, -0.5, 0.36 * wd, 0.3, 0, 0, TAU);
  fillStroke(g, st.body);
  g.restore();
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.12;
    rr(g, side * 0.2 * wd - 0.08, -0.42 - bob, 0.16, 0.42 + bob - lift, 0.06, st.body);
    rr(g, side * 0.2 * wd - 0.1, -0.09 - lift, 0.2, 0.09, 0.04, st.dark);
  }
  g.save();
  g.translate(0, -0.6 - bob + sw * 0.02);
  for (const side of [-1, 1]) poly(g, [side * 0.13, -0.2, side * 0.3, -0.5, side * 0.27, -0.12], st.dark);
  g.beginPath();
  g.ellipse(0, -0.08, 0.25, 0.21, 0, 0, TAU);
  fillStroke(g, st.body);
  poly(g, [-0.14, -0.02, 0.14, -0.02, 0.1, 0.25, -0.1, 0.25], st.belly);
  poly(g, [-0.09, 0.15, 0.09, 0.15, 0.07, 0.28, -0.07, 0.28], MAW);
  for (const side of [-1, 1]) poly(g, [side * 0.09, 0.15, side * 0.065, 0.25, side * 0.04, 0.15], BONE, false);
  circle(g, 0, 0.04, 0.045, INK, false);
  glow(g, st.eye, 8, () => {
    for (const side of [-1, 1]) poly(g, [side * 0.06, -0.1, side * 0.19, -0.17, side * 0.17, -0.06], st.eye);
  });
  g.restore();
}

/** All shoulders and fists, with a small head sunk between them. */
function drawHulk(g: G, st: CreatureStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.04;
  g.scale(st.size, st.size);
  g.lineWidth = Math.max(LW / st.size, 0.02);
  const sh = 0.58 * st.wide;
  const cloth = st.cloth ?? st.dark;
  shadow(g, 0.66 * st.wide, 0.16);
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.08;
    rr(g, side * 0.21 * st.wide - 0.13, -0.44, 0.26, 0.44 - lift, 0.07, cloth);
    rr(g, side * 0.21 * st.wide - 0.15, -0.11 - lift, 0.3, 0.11, 0.04, st.dark);
  }
  g.save();
  g.translate(0, -bob);
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * (sh + 0.03), -1.2);
    g.rotate(-side * (0.12 + sw * side * 0.1));
    rr(g, -0.13, 0, 0.26, 0.64, 0.12, st.body);
    circle(g, 0, 0.74, 0.19, st.dark);
    for (const k of [-1, 0, 1]) line(g, [k * 0.07, 0.8, k * 0.07, 0.9]);
    g.restore();
  }
  g.beginPath();
  g.moveTo(-sh, -1.3);
  g.quadraticCurveTo(0, -1.52, sh, -1.3);
  g.lineTo(sh * 0.62, -0.42);
  g.lineTo(-sh * 0.62, -0.42);
  g.closePath();
  fillStroke(g, st.body);
  g.beginPath();
  g.ellipse(0, -0.74, sh * 0.5, 0.25, 0, 0, TAU);
  g.fillStyle = st.belly;
  g.fill();
  line(g, [0, -1.28, 0, -1.0]);
  line(g, [-sh * 0.6, -1.05, -0.06, -0.98]);
  line(g, [sh * 0.6, -1.05, 0.06, -0.98]);
  rr(g, -sh * 0.64, -0.5, sh * 1.28, 0.13, 0.03, cloth);
  if (st.glow) {
    glow(g, st.glow, 14, () => {
      line(g, [-0.12, -1.2, 0.02, -1.04, -0.07, -0.9, 0.09, -0.72], st.glow!, 2.2);
      line(g, [0.02, -1.04, 0.2, -1.1], st.glow!, 1.8);
    });
  }
  if (st.spikes) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const x = side * (sh * 0.5 + j * 0.2);
        poly(g, [x - 0.07, -1.34 + j * 0.05, x + side * 0.04, -1.62 + j * 0.08, x + 0.07, -1.34 + j * 0.05], st.spikes);
      }
    }
  }
  const hy = -1.47;
  if (st.horns) {
    for (const side of [-1, 1]) poly(g, [side * 0.15, hy - 0.1, side * 0.42, hy - 0.42, side * 0.07, hy - 0.2], st.horns);
  }
  circle(g, 0, hy, 0.2, st.body);
  glow(g, st.eye, st.glow ? 8 : 0, () => {
    for (const side of [-1, 1]) circle(g, side * 0.08, hy - 0.01, 0.042, st.eye, false);
  });
  for (const side of [-1, 1]) line(g, [side * 0.17, hy - 0.11, side * 0.02, hy - 0.05], INK, 1.8);
  rr(g, -0.12, hy + 0.07, 0.24, 0.1, 0.04, st.dark);
  if (st.tusks) {
    for (const side of [-1, 1]) poly(g, [side * 0.09, hy + 0.1, side * 0.115, hy - 0.04, side * 0.04, hy + 0.09], BONE);
  }
  if (st.crown) {
    poly(g, [-0.15, hy - 0.16, -0.17, hy - 0.34, -0.08, hy - 0.26, 0, hy - 0.38, 0.08, hy - 0.26, 0.17, hy - 0.34, 0.15, hy - 0.16], st.crown);
  }
  g.restore();
}

/** A robed sorcerer-king: no legs, no face, just horns and two burning eyes. */
function drawLord(g: G, st: CreatureStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  g.scale(st.size, st.size);
  g.lineWidth = Math.max(LW / st.size, 0.02);
  const cape = st.cloth ?? st.dark;
  const trim = st.crown ?? st.eye;
  shadow(g, 0.55, 0.13);
  g.save();
  g.translate(0, -0.14 + sw * 0.05);
  poly(g, [-0.5, -1.5, 0.5, -1.5, 0.88, -0.2, 0.56, -0.04, 0.3, -0.22, 0, -0.02, -0.3, -0.22, -0.56, -0.04, -0.88, -0.2], cape);
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 0.34, -1.3);
    g.rotate(-side * (0.78 + sw * 0.06));
    poly(g, [-0.1, 0, 0.1, 0, 0.18, 0.56, -0.18, 0.56], st.body);
    circle(g, 0, 0.63, 0.09, st.belly);
    for (const k of [-1, 0, 1]) line(g, [k * 0.05, 0.69, k * 0.08, 0.8]);
    g.restore();
  }
  if (st.glow) {
    const oy = -1.02 - (frame % 2) * 0.04;
    glow(g, st.glow, 18, () => circle(g, 0.82, oy, 0.16, st.glow!));
    circle(g, 0.77, oy - 0.05, 0.05, 'rgba(255,255,255,0.7)', false);
  }
  g.beginPath();
  g.moveTo(-0.3, -1.42);
  g.lineTo(0.3, -1.42);
  g.quadraticCurveTo(0.42, -0.7, 0.6, -0.12);
  for (const [x, y] of [[0.42, -0.24], [0.24, -0.06], [0.08, -0.22], [-0.08, -0.04], [-0.24, -0.22], [-0.42, -0.06], [-0.6, -0.12]]) g.lineTo(x, y);
  g.quadraticCurveTo(-0.42, -0.7, -0.3, -1.42);
  g.closePath();
  fillStroke(g, st.body);
  poly(g, [-0.07, -1.4, 0.07, -1.4, 0.13, -0.2, -0.13, -0.2], st.belly, false);
  rr(g, -0.37, -0.88, 0.74, 0.1, 0.03, st.dark);
  circle(g, 0, -0.83, 0.075, trim);
  for (const side of [-1, 1]) {
    poly(g, [side * 0.34, -1.5, side * 0.64, -1.8, side * 0.54, -1.4], st.horns ?? BONE);
    g.beginPath();
    g.ellipse(side * 0.41, -1.4, 0.2, 0.13, 0, 0, TAU);
    fillStroke(g, st.dark);
  }
  const hy = -1.66;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 0.13, hy - 0.12);
    g.quadraticCurveTo(side * 0.52, hy - 0.2, side * 0.44, hy - 0.62);
    g.quadraticCurveTo(side * 0.3, hy - 0.3, side * 0.05, hy - 0.2);
    g.closePath();
    fillStroke(g, st.horns ?? BONE);
  }
  circle(g, 0, hy, 0.23, st.dark);
  glow(g, st.eye, 10, () => {
    for (const side of [-1, 1]) poly(g, [side * 0.04, hy - 0.01, side * 0.16, hy - 0.08, side * 0.13, hy + 0.04], st.eye, false);
  });
  if (st.crown) {
    poly(g, [-0.17, hy - 0.17, -0.19, hy - 0.36, -0.08, hy - 0.27, 0, hy - 0.42, 0.08, hy - 0.27, 0.19, hy - 0.36, 0.17, hy - 0.17], st.crown);
  }
  g.restore();
}

interface Box { w: number; h: number; ay: number }
/** Canvas size and feet position for a creature, before its size multiplier. */
function creatureBox(st: CreatureStyle): Box {
  switch (st.shape) {
    case 'hound': return st.rider ? { w: 1.7 * st.wide, h: 2.3, ay: 2.12 } : { w: 1.7 * st.wide, h: 1.5, ay: 1.32 };
    case 'hulk': return { w: 2.3 * st.wide, h: 2.25, ay: 2.07 };
    case 'lord': return { w: 2.4, h: 2.8, ay: 2.6 };
    default: return { w: (0.62 * st.wide + 0.75) * 1.25 + (st.club ? 0.9 : 0), h: st.club ? 2.2 : 2.0, ay: st.club ? 1.82 : 1.82 };
  }
}
function drawCreature(g: G, st: CreatureStyle, frame: number): void {
  switch (st.shape) {
    case 'zombie': drawZombie(g, st, frame); break;
    case 'hound': drawHound(g, st, frame); break;
    case 'hulk': drawHulk(g, st, frame); break;
    case 'lord': drawLord(g, st, frame); break;
    default: drawGoblin(g, st, frame);
  }
}

const GUARD_SCALE = 1.75;
/** The heavy ally, seen from behind like the rest of the squad. */
function drawGuard(g: G, st: GuardStyle, frame: number): void {
  const sw = Math.sin((frame / FRAMES) * TAU);
  const bob = Math.abs(sw) * 0.03;
  g.scale(GUARD_SCALE, GUARD_SCALE);
  g.lineWidth = (LW / GUARD_SCALE) * 1.3;
  shadow(g, 0.56, 0.16);
  if (st.kind === 'golem') {
    for (const side of [-1, 1]) {
      const lift = Math.max(0, side * sw) * 0.07;
      rr(g, side * 0.2 - 0.14, -0.42, 0.28, 0.42 - lift, 0.08, st.dark);
    }
    g.save();
    g.translate(0, -bob);
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * 0.52, -1.1);
      g.rotate(-side * (0.1 + sw * side * 0.08));
      rr(g, -0.14, 0, 0.28, 0.5, 0.1, st.body);
      circle(g, 0, 0.62, 0.2, st.dark);
      g.restore();
    }
    poly(g, [-0.46, -1.1, -0.3, -1.33, 0.28, -1.35, 0.48, -1.08, 0.4, -0.42, -0.4, -0.42], st.body);
    poly(g, [0.28, -1.35, 0.48, -1.08, 0.4, -0.42, 0.2, -0.8], st.dark, false);
    glow(g, st.glow, 12, () => {
      line(g, [-0.22, -1.22, -0.06, -0.97, -0.19, -0.76, 0, -0.55], st.glow, 2.2);
      line(g, [-0.06, -0.97, 0.12, -1.04], st.glow, 1.8);
    });
    for (const side of [-1, 1]) {
      circle(g, side * 0.47, -1.15, 0.21, st.body);
      circle(g, side * 0.5, -1.2, 0.06, st.accent, false);
    }
    rr(g, -0.17, -1.6, 0.34, 0.31, 0.09, st.body);
    glow(g, st.glow, 8, () => line(g, [-0.07, -1.52, 0.07, -1.52, 0, -1.4, 0, -1.36], st.glow, 1.8));
    g.restore();
    return;
  }
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * sw) * 0.07;
    rr(g, side * 0.17 - 0.12, -0.44, 0.24, 0.44 - lift, 0.06, st.dark);
    rr(g, side * 0.17 - 0.14, -0.12 - lift, 0.28, 0.12, 0.04, '#2a2620');
  }
  g.save();
  g.translate(0, -bob);
  // Rotary cannon over the right shoulder, slab shield on the left arm.
  for (const dx of [-0.05, 0, 0.05]) rr(g, 0.47 + dx, -1.82, 0.05, 0.9, 0.02, '#2b2f36');
  rr(g, 0.39, -1.3, 0.22, 0.4, 0.05, '#3a3f48');
  rr(g, 0.4, -1.62, 0.2, 0.07, 0.02, '#6a717c');
  rr(g, -0.74, -1.22, 0.2, 0.84, 0.06, st.dark);
  rr(g, -0.74, -0.98, 0.2, 0.09, 0.02, st.accent, false);
  rr(g, -0.42, -1.2, 0.84, 0.8, 0.16, st.body);
  rr(g, -0.42, -0.52, 0.84, 0.1, 0.03, st.dark);
  rr(g, -0.27, -1.12, 0.54, 0.52, 0.1, st.dark);
  circle(g, 0, -0.84, 0.16, '#2b2f36');
  circle(g, 0, -0.84, 0.06, '#6a717c', false);
  rr(g, -0.27, -1.12, 0.54, 0.07, 0.02, st.accent, false);
  for (const side of [-1, 1]) {
    rr(g, side * 0.48 - 0.1, -1.06, 0.2, 0.52, 0.08, st.body);
    g.beginPath();
    g.ellipse(side * 0.47, -1.14, 0.21, 0.15, 0, 0, TAU);
    fillStroke(g, st.dark);
    line(g, [side * 0.37, -1.1, side * 0.47, -1.19, side * 0.57, -1.1], st.accent, 1.6);
  }
  circle(g, 0, -1.4, 0.24, st.dark);
  rr(g, -0.045, -1.64, 0.09, 0.3, 0.02, st.accent, false);
  g.restore();
}

function drawCage(g: G, st: GuardStyle): void {
  shadow(g, 1.15, 0.22);
  rr(g, -1.12, -0.18, 2.24, 0.18, 0.04, '#2b2f36');
  rr(g, -1.0, -2.5, 2.0, 2.34, 0.04, 'rgba(14,16,24,0.22)', false);
  g.save();
  g.scale(0.7, 0.7);
  g.translate(0, -0.26);
  drawGuard(g, st, 0);
  g.restore();
  g.lineWidth = LW;
  for (let x = -0.92; x <= 0.93; x += 0.46) rr(g, x - 0.04, -2.5, 0.08, 2.34, 0.03, '#59606c');
  rr(g, -1.12, -2.64, 2.24, 0.2, 0.05, '#2b2f36');
  rr(g, -1.0, -1.32, 2.0, 0.1, 0.03, '#3a3f48');
  rr(g, -0.16, -1.48, 0.32, 0.36, 0.06, '#f2c230');
  g.beginPath();
  g.arc(0, -1.48, 0.1, Math.PI, 0);
  g.stroke();
  circle(g, 0, -1.3, 0.045, INK, false);
}

function drawBarricade(g: G, t: Theme['barricade']): void {
  if (t.kind === 'palisade') {
    rr(g, -1.02, -0.5, 2.04, 0.12, 0.03, t.c2);
    for (let i = 0; i < 6; i++) {
      const x = -0.84 + i * 0.336;
      const top = -0.98 - (i % 2) * 0.1;
      poly(g, [x - 0.14, 0, x - 0.14, top + 0.2, x, top, x + 0.14, top + 0.2, x + 0.14, 0], t.c1);
      line(g, [x - 0.05, -0.1, x - 0.05, top + 0.3], t.c2);
    }
    rr(g, -1.02, -0.72, 2.04, 0.1, 0.03, t.c3);
    return;
  }
  // Sandbags: two courses, the upper one offset like brickwork.
  for (let row = 0; row < 2; row++) {
    const y = -0.34 - row * 0.3;
    const n = row === 0 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const wd = 2 / 3;
      const x = row === 0 ? -1 + i * wd : -1 + wd / 2 + i * wd;
      rr(g, x + 0.01, y, wd - 0.02, 0.34, 0.14, row === 0 ? t.c2 : t.c1);
      line(g, [x + 0.14, y + 0.17, x + wd - 0.14, y + 0.17], 'rgba(0,0,0,0.25)');
    }
  }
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
    const b = creatureBox(st);
    const w = b.w * st.size;
    const h = b.h * st.size;
    const frames: Sprite[] = [];
    for (let f = 0; f < FRAMES; f++) frames.push(make(w, h, w / 2, b.ay * st.size, (g) => drawCreature(g, st, f), true));
    enemy[kind] = frames;
  }
  const guard: Sprite[] = [];
  for (let f = 0; f < FRAMES; f++) guard.push(make(3.1, 3.5, 1.55, 3.3, (g) => drawGuard(g, theme.guard, f), true));
  const crate = make(2.1, 1.6, 1.05, 1.36, (g) => drawCrate(g, theme.crate), true);
  const cage = make(2.6, 3.0, 1.3, 2.8, (g) => drawCage(g, theme.guard), true);
  const barrel = make(1.3, 1.6, 0.65, 1.38, (g) => drawBarrel(g, theme.barrel), true);
  const barricade = make(2.1, 1.2, 1.05, 1.1, (g) => drawBarricade(g, theme.barricade));
  const decor = theme.biomes.map((b) => b.decor.map((d) => make(d.h * 1.4 + 0.4, d.h + 0.4, d.h * 0.7 + 0.2, d.h + 0.2, (g) => drawDecor(g, d))));
  return { unit, enemy, guard, crate, cage, barrel, barricade, decor };
}
