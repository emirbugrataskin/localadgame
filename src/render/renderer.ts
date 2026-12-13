// Draws the simulation with fake perspective: everything is a flat sprite,
// scaled and placed by its distance down the road.

import { hashStr, mix } from '../core/rng';
import type { Sim } from '../sim/sim';
import { ROAD_HALF, type Op, type Reward } from '../sim/types';
import type { Biome, Theme } from '../themes/theme';
import type { Fx } from './fx';
import { FRAMES, buildSprites, type Sprite, type SpriteSet } from './sprites';

const K = 0.075; // perspective strength
const FAR = 52; // how far things on the road are drawn
const HORIZON = 420; // how far the ground itself is drawn
const MAX_VIS = 60;
const FALLBACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const DANGER = '#ff3b30';

/** `good` and `bad` colour the feedback after a choice. On the road every number pane is the same blue. */
export const GATE_COLORS = { good: '#2f9bff', bad: '#ff4747', buff: '#ffb629', mystery: '#8d5cf0' };

export function opText(op: Op): string {
  switch (op.t) {
    case 'add': return op.v >= 0 ? `+${op.v}` : `−${-op.v}`;
    case 'mul': return `×${op.v}`;
    case 'div': return `÷${op.v}`;
    default: return `+${op.v}%`;
  }
}
export function opCaption(op: Op): string {
  return op.t === 'rate' ? 'ATIŞ HIZI' : op.t === 'dmg' ? 'HASAR' : '';
}
/** Colour says what kind of pane it is, never whether it is the right one: that takes reading it. */
function opColor(op: Op): string {
  return op.t === 'rate' || op.t === 'dmg' ? GATE_COLORS.buff : GATE_COLORS.good;
}
export function rewardText(r: Reward): string {
  switch (r.t) {
    case 'weapon': return 'SİLAH ▲';
    case 'soldiers': return `+${r.v}`;
    case 'rate': return `HIZ +${r.v}%`;
    case 'coins': return `${r.v} ALTIN`;
    case 'guard': return 'KURTAR';
  }
}
function rewardColor(r: Reward): string {
  if (r.t === 'guard') return '#7dff6b';
  return r.t === 'weapon' ? '#b06bff' : r.t === 'soldiers' ? GATE_COLORS.good : r.t === 'rate' ? GATE_COLORS.buff : '#f2c230';
}

interface Item {
  z: number;
  kind: number; // 0 unit, 1 enemy, 2 gate, 3 crate, 4 barrel, 5 bullet, 6 guard, 7 barricade
  ref: unknown;
  x: number;
  f: number;
}

export class Renderer {
  private g: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private cx = 0;
  private hy = 0;
  private by = 0;
  private unit = 0;
  private camZ = 0;
  private squadZ = 0;
  private guardZ = 0;
  private sx = 0;
  private sy = 0;
  private theme!: Theme;
  private sprites!: SpriteSet;
  private biome!: Biome;
  private biomeIdx = -1;
  private backdrop: HTMLCanvasElement | null = null;
  private items: Item[] = [];
  private itemN = 0;
  private shownN = 0;
  private font = FALLBACK;
  private numFont = FALLBACK;
  /** Defense: the scenery stands still while the road itself moves. */
  private still = false;
  // projection outputs
  private px = 0;
  private py = 0;
  private ps = 0;

  constructor(private canvas: HTMLCanvasElement, theme: Theme) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.setTheme(theme);
    this.resize();
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.font = `${theme.ui.display}, ${FALLBACK}`;
    this.numFont = `${theme.ui.num}, ${FALLBACK}`;
    this.sprites = buildSprites(theme);
    this.biomeIdx = -1;
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * this.dpr));
    const h = Math.max(1, Math.round(r.height * this.dpr));
    if (w === this.W && h === this.H) return;
    this.W = this.canvas.width = w;
    this.H = this.canvas.height = h;
    this.cx = w / 2;
    this.hy = h * 0.15;
    this.by = h * 0.82;
    this.unit = (w * 0.93) / (ROAD_HALF * 2);
    this.backdrop = null;
  }

  private setBiome(idx: number): void {
    const list = this.theme.biomes;
    const i = ((idx % list.length) + list.length) % list.length;
    if (i === this.biomeIdx && this.backdrop) return;
    this.biomeIdx = i;
    this.biome = list[i];
    this.backdrop = this.buildBackdrop();
  }

  /** Sky and distant hills, drawn once per biome and size. */
  private buildBackdrop(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.W;
    c.height = Math.ceil(this.hy) + 2;
    const g = c.getContext('2d')!;
    const b = this.biome;
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, b.skyTop);
    grad.addColorStop(1, b.skyBot);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    const seed = hashStr(this.theme.id + b.name);
    for (let layer = 0; layer < 2; layer++) {
      const amp = c.height * (layer === 0 ? 0.3 : 0.17);
      const base = c.height * (layer === 0 ? 0.72 : 0.86);
      const p1 = (mix(seed, layer) % 628) / 100;
      const p2 = (mix(seed, layer + 9) % 628) / 100;
      g.beginPath();
      g.moveTo(0, c.height);
      for (let x = 0; x <= c.width; x += 6) {
        const u = x / c.width;
        const y = base - amp * (0.5 + 0.3 * Math.sin(u * 7 + p1) + 0.2 * Math.sin(u * 17 + p2));
        g.lineTo(x, y);
      }
      g.lineTo(c.width, c.height);
      g.closePath();
      g.globalAlpha = layer === 0 ? 0.35 : 0.6;
      g.fillStyle = b.ground;
      g.fill();
      g.globalAlpha = layer === 0 ? 0.3 : 0.2;
      g.fillStyle = b.skyTop;
      g.fill();
    }
    g.globalAlpha = 1;
    return c;
  }

  private proj(x: number, z: number): void {
    const s = 1 / (1 + (z - this.camZ) * K);
    this.ps = this.unit * s;
    this.px = this.cx + x * this.ps + this.sx;
    this.py = this.hy + (this.by - this.hy) * s + this.sy;
  }

  private push(z: number, kind: number, ref: unknown, x = 0, f = 0): void {
    let it = this.items[this.itemN];
    if (!it) {
      it = { z, kind, ref, x, f };
      this.items[this.itemN] = it;
    } else {
      it.z = z; it.kind = kind; it.ref = ref; it.x = x; it.f = f;
    }
    this.itemN++;
  }

  private sprite(sp: Sprite, x: number, z: number, scale = 1, flash = false, lift = 0): void {
    this.proj(x, z);
    const k = this.ps * scale;
    const img = flash && sp.flash ? sp.flash : sp.img;
    this.g.drawImage(img, this.px - sp.ax * k, this.py - sp.ay * k - lift * this.ps, sp.w * k, sp.h * k);
  }

  draw(sim: Sim, fx: Fx, time: number, dt: number): void {
    const g = this.g;
    const W = this.W;
    const H = this.H;
    this.setBiome(sim.def.biome);
    const b = this.biome;
    this.still = sim.def.mode === 'defense';
    // In defense the camera stands a little behind the wall, so the squad
    // waiting behind it stays in frame.
    this.camZ = sim.z - (this.still ? 2.4 : 1.3);
    this.squadZ = sim.z;
    const sh = fx.shake * fx.shake * this.unit * 0.9;
    this.sx = sh ? (Math.random() * 2 - 1) * sh : 0;
    this.sy = sh ? (Math.random() * 2 - 1) * sh : 0;

    // --- Background
    g.drawImage(this.backdrop!, 0, 0);
    g.fillStyle = b.ground;
    g.fillRect(0, this.hy, W, H - this.hy);
    const near = this.camZ - 6;
    const far = this.camZ + HORIZON;
    // Scenery is laid out in "ground" coordinates: they follow the camera in
    // attack mode and stay put in defense.
    const gz = this.still ? this.camZ : 0;
    g.fillStyle = b.groundAlt;
    for (let zi = Math.floor((near - gz) / 8) * 8; zi + gz < far; zi += 8) {
      this.proj(0, Math.max(zi + gz, near));
      const y1 = this.py;
      this.proj(0, zi + gz + 4);
      g.fillRect(0, this.py, W, y1 - this.py);
    }
    // Road
    this.quadZ(-ROAD_HALF, ROAD_HALF, near, far, b.road);
    for (let zi = Math.floor(near / 6) * 6; zi < far; zi += 6) this.quadZ(-ROAD_HALF, ROAD_HALF, Math.max(zi, near), zi + 3, b.roadAlt);
    this.quadZ(-ROAD_HALF - 0.28, -ROAD_HALF, near, far, b.edge);
    this.quadZ(ROAD_HALF, ROAD_HALF + 0.28, near, far, b.edge);
    if (this.still) {
      // A moving belt: arrows run down it toward the wall.
      g.globalAlpha = 0.3;
      for (let zi = Math.floor(near / 5) * 5; zi < this.camZ + FAR + 20; zi += 5) {
        if (zi < this.camZ + 1.5) continue;
        for (const x of [-2.5, 2.5]) this.chevron(x, zi, 0.9, b.line);
      }
      g.globalAlpha = 1;
      for (let zi = Math.floor(near / 2) * 2; zi < this.camZ + FAR + 20; zi += 2) {
        this.quadZ(-ROAD_HALF - 0.28, -ROAD_HALF, Math.max(zi, near), zi + 1, b.roadAlt);
        this.quadZ(ROAD_HALF, ROAD_HALF + 0.28, Math.max(zi, near), zi + 1, b.roadAlt);
      }
    } else {
      g.globalAlpha = 0.55;
      for (let zi = Math.floor(near / 4) * 4; zi < far; zi += 4) this.quadZ(-0.07, 0.07, Math.max(zi, near), zi + 1.8, b.line);
      g.globalAlpha = 1;
      this.finishLine(sim);
    }
    this.hazards(sim, time);
    // Haze toward the horizon
    const haze = g.createLinearGradient(0, this.hy, 0, this.hy + H * 0.1);
    haze.addColorStop(0, b.skyBot);
    haze.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 0.85;
    g.fillStyle = haze;
    g.fillRect(0, this.hy, W, H * 0.1);
    g.globalAlpha = 1;

    this.decor(near - gz, this.camZ + FAR + 30 - gz, gz);

    // --- Things on the road, far to near
    this.itemN = 0;
    for (const gate of sim.gates) if (!gate.done) this.push(gate.z, 2, gate);
    for (const e of sim.enemies) this.push(e.z, 1, e);
    for (const c of sim.crates) this.push(c.z, 3, c);
    for (const br of sim.barrels) this.push(br.z, 4, br);
    for (const bl of sim.bullets) this.push(bl.z, 5, bl);
    // The squad: a sunflower-packed blob whose size follows the head count.
    const vis = Math.min(MAX_VIS, sim.n);
    this.shownN += (vis - this.shownN) * Math.min(1, dt * 12);
    const shown = sim.status === 'lost' ? 0 : Math.max(Math.min(vis, 1), Math.round(this.shownN));
    const hw = sim.hw;
    // In defense the squad stands back from the line, behind its wall.
    const back = this.still ? hw * 0.8 + 0.25 : hw * 0.25;
    for (let i = 0; i < shown; i++) {
      const rad = Math.sqrt((i + 0.5) / shown);
      const a = i * 2.39996323;
      this.push(sim.z + Math.sin(a) * rad * hw * 0.8 - back, 0, null, sim.x + Math.cos(a) * rad * hw * 0.95, i);
    }
    this.guardZ = sim.z + hw * 0.8 - back + (this.still ? -0.1 : 0.95);
    for (let i = 0; i < sim.guards.length; i++) {
      this.push(this.guardZ, 6, sim.guards[i], sim.x + (i - (sim.guards.length - 1) / 2) * 1.7, i);
    }
    if (this.still) for (let x = -ROAD_HALF + 1; x < ROAD_HALF; x += 2) this.push(sim.z + 0.75, 7, null, x);
    const items = this.items;
    items.length = this.itemN;
    items.sort((p, q) => q.z - p.z);

    const walk = sim.status === 'run' && !this.still ? time * (4 + sim.speed * 1.1) : 0;
    const unitFrames = this.sprites.unit[sim.tier - 1];
    for (let i = 0; i < this.itemN; i++) {
      const it = items[i];
      switch (it.kind) {
        case 0:
          this.sprite(unitFrames[Math.floor(walk + it.f * 1.37) % FRAMES], it.x, it.z, 0.82);
          break;
        case 1: this.enemy(it.ref as Sim['enemies'][0], sim, time); break;
        case 2: this.gate(it.ref as Sim['gates'][0], sim, time); break;
        case 3: this.crate(it.ref as Sim['crates'][0], sim); break;
        case 4: {
          const br = it.ref as Sim['barrels'][0];
          this.sprite(this.sprites.barrel, br.x, br.z, 1, sim.t - br.hitT < 0.07);
          break;
        }
        case 5: this.bullet(it.ref as Sim['bullets'][0]); break;
        case 6: {
          const gd = it.ref as Sim['guards'][0];
          const sp = this.sprites.guard[Math.floor(walk * 0.6 + it.f) % FRAMES];
          this.sprite(sp, it.x, it.z, 1, sim.t - gd.hitT < 0.09);
          const by = this.py - sp.ay * this.ps - this.ps * 0.12;
          this.bar(this.px, by, this.ps * 1.5, gd.hp / gd.max, '#7dff6b');
          // Time left before it goes; blinks near the end.
          if (gd.left > 3 || Math.floor(time * 6) % 2 === 0) this.bar(this.px, by + Math.max(4, this.ps * 0.22), this.ps * 1.5, gd.left / gd.dur, '#ffd34d');
          break;
        }
        case 7: this.sprite(this.sprites.barricade, it.x, it.z); break;
      }
    }

    if (shown > 0) this.badge(sim);
    this.particles(fx);

    if (fx.flash > 0) {
      g.globalAlpha = Math.min(0.5, fx.flash);
      g.fillStyle = fx.flashColor;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  }

  /** A flat strip on the ground between two depths. */
  private quadZ(x1: number, x2: number, z1: number, z2: number, color: string): void {
    const g = this.g;
    this.proj(x1, z1);
    const ax = this.px;
    const ay = this.py;
    this.proj(x2, z1);
    const bx = this.px;
    this.proj(x2, z2);
    const cx = this.px;
    const cy = this.py;
    this.proj(x1, z2);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, ay);
    g.lineTo(cx, cy);
    g.lineTo(this.px, cy);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  /** An arrow painted on the road, pointing toward the camera. */
  private chevron(x: number, z: number, size: number, color: string): void {
    const g = this.g;
    g.fillStyle = color;
    g.beginPath();
    this.proj(x - size, z + size);
    g.moveTo(this.px, this.py);
    this.proj(x, z);
    g.lineTo(this.px, this.py);
    this.proj(x + size, z + size);
    g.lineTo(this.px, this.py);
    this.proj(x + size, z + size + 0.5);
    g.lineTo(this.px, this.py);
    this.proj(x, z + 0.5);
    g.lineTo(this.px, this.py);
    this.proj(x - size, z + size + 0.5);
    g.lineTo(this.px, this.py);
    g.closePath();
    g.fill();
  }

  /** Lanes the boss is about to strike: they pulse faster as time runs out. */
  private hazards(sim: Sim, time: number): void {
    if (!sim.hazards.length) return;
    const g = this.g;
    const far = sim.boss ? sim.boss.z : this.camZ + FAR;
    for (const h of sim.hazards) {
      const u = 1 - h.t / h.dur;
      const x1 = Math.max(-ROAD_HALF, h.x - h.hw);
      const x2 = Math.min(ROAD_HALF, h.x + h.hw);
      const beat = 0.5 + 0.5 * Math.sin(time * (10 + u * 26));
      g.globalAlpha = 0.2 + 0.22 * u + 0.14 * beat;
      this.quadZ(x1, x2, this.camZ - 6, far, DANGER);
      g.globalAlpha = 0.95;
      this.quadZ(x1, x1 + 0.16, this.camZ - 6, far, '#ffffff');
      this.quadZ(x2 - 0.16, x2, this.camZ - 6, far, '#ffffff');
      // Warning arrows sweep down the lane.
      g.globalAlpha = 0.75;
      const off = (time * 14) % 5;
      for (let z = far - off; z > this.camZ + 1; z -= 5) this.chevron((x1 + x2) / 2, z, Math.min(1.4, (x2 - x1) * 0.3), '#ffffff');
      g.globalAlpha = 1;
    }
  }

  private finishLine(sim: Sim): void {
    const z = sim.def.length;
    if (z > this.camZ + FAR || z < this.camZ - 4) return;
    const cells = 10;
    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < cells; c++) {
        const x = -ROAD_HALF + c;
        this.quadZ(x, x + 1, z + row, z + row + 1, (c + row) % 2 === 0 ? '#ffffff' : '#20232b');
      }
    }
  }

  private decor(near: number, far: number, shift: number): void {
    const list = this.sprites.decor[this.biomeIdx];
    const seed = hashStr(this.theme.id) + this.biomeIdx;
    const step = 2.5;
    for (let zi = Math.floor(far / step); zi * step > near; zi--) {
      for (let side = -1; side <= 1; side += 2) {
        const h = mix(seed, zi * 2 + (side > 0 ? 1 : 0));
        if (h % 100 > 62) continue;
        const sp = list[(h >>> 8) % list.length];
        const x = side * (ROAD_HALF + 1.2 + sp.w * 0.5 + ((h >>> 12) % 100) / 16);
        this.sprite(sp, x, zi * step + shift);
      }
    }
  }

  private enemy(e: Sim['enemies'][0], sim: Sim, time: number): void {
    const frames = this.sprites.enemy[e.kind];
    const f = e.aggro ? Math.floor(time * (3 + e.speed * 1.4) + e.id * 1.7) % FRAMES : 0;
    const sp = frames[f];
    const flash = sim.t - e.hitT < 0.07 && !e.shield;
    const g = this.g;
    if (e.elite) {
      // The boss's escort stands on a red mark so it is easy to pick out.
      this.proj(e.x, e.z);
      g.globalAlpha = 0.55 + 0.25 * Math.sin(time * 9);
      g.strokeStyle = DANGER;
      g.lineWidth = Math.max(2, this.ps * 0.14);
      g.beginPath();
      g.ellipse(this.px, this.py, this.ps * 1.25, this.ps * 0.42, 0, 0, 6.2832);
      g.stroke();
      g.globalAlpha = 1;
    }
    this.sprite(sp, e.x, e.z, 1, flash);
    const top = this.py - sp.ay * this.ps;
    if ((e.kind === 'brute' || e.kind === 'bomber') && (e.hp < e.maxHp || e.elite)) {
      this.bar(this.px, top - this.ps * 0.1, this.ps * 1.4, e.hp / e.maxHp, '#ff5a4d');
    }
    if (e.shield) {
      const rx = sp.w * 0.5 * this.ps;
      const ry = sp.ay * 0.55 * this.ps;
      const cy = this.py - sp.ay * 0.5 * this.ps;
      const hit = sim.t - e.hitT < 0.1;
      g.globalAlpha = hit ? 0.5 : 0.22 + 0.06 * Math.sin(time * 6);
      g.fillStyle = '#8fd8ff';
      g.beginPath();
      g.ellipse(this.px, cy, rx, ry, 0, 0, 6.2832);
      g.fill();
      g.globalAlpha = 0.9;
      g.strokeStyle = '#eaffff';
      g.lineWidth = Math.max(2, this.ps * 0.09);
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  private bar(x: number, y: number, w: number, frac: number, color: string): void {
    const g = this.g;
    const h = Math.max(3, w * 0.13);
    g.fillStyle = 'rgba(10,12,18,0.75)';
    g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    g.fillStyle = color;
    g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
  }

  /** Labels are written in capitals; themes with a blackletter face get title case. */
  private say(text: string): string {
    if (this.theme.ui.caps) return text;
    return text.toLocaleLowerCase('tr').replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('tr'));
  }

  private label(text: string, x: number, y: number, size: number, fill: string, weight = 800): void {
    const g = this.g;
    text = this.say(text);
    // Pure figures (+12, ×2, −30%) get the numeral face.
    g.font = `${weight} ${Math.max(6, size)}px ${/\p{L}/u.test(text) ? this.font : this.numFont}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, size * 0.2);
    g.strokeStyle = 'rgba(12,14,22,0.9)';
    g.strokeText(text, x, y);
    g.fillStyle = fill;
    g.fillText(text, x, y);
  }

  private gate(gate: Sim['gates'][0], sim: Sim, time: number): void {
    const g = this.g;
    this.proj(0, gate.z);
    const ps = this.ps;
    const gy = this.py;
    const ox = this.px;
    const top = gy - 2.9 * ps;
    for (const p of gate.panes) {
      const x1 = ox + (p.x - p.w / 2) * ps;
      const x2 = ox + (p.x + p.w / 2) * ps;
      const col = p.hidden ? GATE_COLORS.mystery : opColor(p.op);
      const hit = p.grow && sim.t - p.hitT < 0.08;
      g.globalAlpha = hit ? 0.75 : 0.5;
      g.fillStyle = col;
      g.fillRect(x1, top, x2 - x1, gy - top);
      g.globalAlpha = 0.9;
      g.fillRect(x1, top, x2 - x1, ps * 0.5);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(16,18,28,0.85)';
      g.fillRect(x1 - ps * 0.07, top, ps * 0.14, gy - top);
      g.fillRect(x2 - ps * 0.07, top, ps * 0.14, gy - top);
      const mx = (x1 + x2) / 2;
      const size = Math.min(ps * 1.25, (x2 - x1) * 0.34);
      if (p.hidden) {
        const bob = Math.sin(time * 3 + gate.id) * 0.08;
        this.label('?', mx, gy - ps * (1.45 + bob), size * 1.35, '#ffffff', 800);
        continue;
      }
      const cap = opCaption(p.op);
      this.label(opText(p.op), mx, gy - ps * (cap ? 1.25 : 1.45), size, '#ffffff', 800);
      if (cap) this.label(cap, mx, gy - ps * 2.15, size * 0.42, '#ffffff');
      if (p.grow) {
        const bw = (x2 - x1) * 0.6;
        const full = p.op.v >= p.grow.max;
        this.bar(mx, gy - ps * 0.55, bw, full ? 1 : p.prog / p.grow.per, '#ffffff');
        if (!full && Math.floor(time * 3) % 2 === 0) this.label('ATEŞ ET ▲', mx, gy - ps * 2.3, size * 0.36, '#fff3a0');
        if (full) this.label('TAM', mx, gy - ps * 2.3, size * 0.36, '#b8ffb0');
      }
    }
  }

  private crate(c: Sim['crates'][0], sim: Sim): void {
    const sp = c.reward.t === 'guard' ? this.sprites.cage : this.sprites.crate;
    this.sprite(sp, c.x, c.z, 1, sim.t - c.hitT < 0.07);
    const ps = this.ps;
    const topY = this.py - sp.ay * ps;
    this.bar(this.px, topY - ps * 0.05, ps * 1.5, c.hp / c.maxHp, '#7dff6b');
    const text = this.say(rewardText(c.reward));
    const size = ps * 0.52;
    const g = this.g;
    g.font = `800 ${Math.max(6, size)}px ${this.font}`;
    const tw = g.measureText(text).width + size * 0.9;
    const y = topY - ps * 0.75;
    g.fillStyle = rewardColor(c.reward);
    g.beginPath();
    g.roundRect(this.px - tw / 2, y - size * 0.75, tw, size * 1.5, size * 0.5);
    g.fill();
    g.lineWidth = Math.max(1.5, size * 0.12);
    g.strokeStyle = 'rgba(12,14,22,0.9)';
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#10121c';
    g.fillText(text, this.px, y + size * 0.04);
  }

  private bullet(b: Sim['bullets'][0]): void {
    const g = this.g;
    const st = this.theme.weapons[b.tier - 1].bullet;
    this.proj(b.x, b.z);
    const x2 = this.px;
    const ps = this.ps;
    const y2 = this.py - ps * 0.85;
    if (st.kind === 'orb' || st.kind === 'rocket') {
      const r = st.w * ps * (st.kind === 'rocket' ? 1 : 1.2);
      g.globalAlpha = 0.4;
      g.fillStyle = st.glow;
      g.beginPath();
      g.arc(x2, y2, r * 2.1, 0, 6.2832);
      g.fill();
      if (st.kind === 'rocket') {
        this.proj(b.x, b.z - st.len * 2);
        g.lineCap = 'round';
        g.strokeStyle = st.glow;
        g.lineWidth = r * 1.3;
        g.beginPath();
        g.moveTo(x2, y2);
        g.lineTo(this.px, this.py - this.ps * 0.85);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = st.color;
      g.beginPath();
      g.arc(x2, y2, r, 0, 6.2832);
      g.fill();
      return;
    }
    this.proj(b.x - (b.vx / b.vz) * st.len, b.z - st.len);
    const x1 = this.px;
    const y1 = this.py - this.ps * 0.85;
    g.lineCap = 'round';
    g.strokeStyle = st.glow;
    g.globalAlpha = 0.45;
    g.lineWidth = st.w * ps * 2.6;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = st.color;
    g.lineWidth = Math.max(1, st.w * ps);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  /** Head count above the squad. */
  private badge(sim: Sim): void {
    const g = this.g;
    this.proj(sim.x, sim.z + (this.still ? -0.25 : sim.hw * 0.55));
    const size = this.unit * 0.62;
    const text = String(sim.n);
    g.font = `800 ${size}px ${this.numFont}`;
    const tw = g.measureText(text).width + size * 0.9;
    let y = this.py - this.ps * 2.25;
    if (sim.guards.length) {
      // Guards stand taller than the squad: the count sits above their health bars.
      this.proj(sim.x, this.guardZ);
      y = Math.min(y, this.py - (this.sprites.guard[0].ay + 0.62) * this.ps);
    }
    g.fillStyle = this.theme.ui.accent2;
    g.beginPath();
    g.roundRect(this.px - tw / 2, y - size * 0.72, tw, size * 1.44, size * 0.72);
    g.fill();
    g.lineWidth = size * 0.12;
    g.strokeStyle = 'rgba(12,14,22,0.9)';
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillText(text, this.px, y + size * 0.05);
  }

  private particles(fx: Fx): void {
    const g = this.g;
    for (const p of fx.parts) {
      if (p.z < this.camZ - 5) continue;
      this.proj(p.x, p.z);
      const ps = this.ps;
      const y = this.py - p.y * ps;
      const u = p.life / p.max;
      if (p.kind === 'ring') {
        const r = p.size * ps * (0.3 + 0.7 * u);
        g.globalAlpha = (1 - u) * 0.8;
        g.strokeStyle = p.color;
        g.lineWidth = ps * 0.22 * (1 - u) + 1;
        g.beginPath();
        g.ellipse(this.px, y, r, r * 0.42, 0, 0, 6.2832);
        g.stroke();
      } else if (p.kind === 'puff') {
        g.globalAlpha = (1 - u) * 0.85;
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(this.px, y, p.size * ps * (0.35 + 0.65 * u), 0, 6.2832);
        g.fill();
      } else {
        g.globalAlpha = 1 - u * u;
        g.fillStyle = p.color;
        const s = p.size * ps;
        g.fillRect(this.px - s / 2, y - s / 2, s, s);
      }
    }
    g.globalAlpha = 1;
    for (const t of fx.texts) {
      // Never behind the squad: a label the squad has run past would balloon off-screen.
      this.proj(t.x, Math.max(t.z, this.squadZ + 0.5));
      const u = t.life / t.max;
      const pop = u < 0.15 ? 0.6 + (u / 0.15) * 0.6 : 1.2 - Math.min(0.2, (u - 0.15) * 1.5);
      g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      this.label(t.text, this.px, this.py - t.y * this.ps, this.unit * 0.8 * t.size * pop, t.color, 800);
    }
    g.globalAlpha = 1;
  }
}
