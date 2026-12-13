// All sound is synthesised with Web Audio: no audio files to download.
// Each theme supplies a scale, tempo and timbre, so themes sound different too.

import { Rng, hashStr } from '../core/rng';
import type { ThemeAudio } from '../themes/theme';

export type MusicMode = 'off' | 'menu' | 'play' | 'boss';

const STEPS = 16;
const BARS = 4;
const PROG = [0, 0, 3, 4];

function midi(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private theme: ThemeAudio;
  private sfxOn = true;
  private musicOn = true;
  private mode: MusicMode = 'off';
  private timer: number | null = null;
  private nextT = 0;
  private step = 0;
  private lead: number[] = [];
  private last: Record<string, number> = {};

  constructor(theme: ThemeAudio) {
    this.theme = theme;
    this.makePattern();
  }

  /** Must be called from a tap or key press; browsers block audio before that. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      const master = ctx.createDynamicsCompressor();
      master.threshold.value = -14;
      master.ratio.value = 6;
      master.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(master);
      this.musicBus = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      this.musicBus.connect(lp);
      lp.connect(master);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      if (this.mode !== 'off') this.startLoop();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  setEnabled(sfx: boolean, music: boolean): void {
    this.sfxOn = sfx;
    this.musicOn = music;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    this.sfxBus.gain.value = this.sfxOn ? 0.5 : 0;
    this.musicBus.gain.value = this.musicOn ? 0.2 : 0;
  }

  setTheme(theme: ThemeAudio): void {
    this.theme = theme;
    this.makePattern();
  }

  // ---------------------------------------------------------------- helpers

  private ok(name: string, gap: number): boolean {
    if (!this.ctx || !this.sfxOn || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < gap) return false;
    this.last[name] = now;
    return true;
  }

  private tone(bus: GainNode, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(bus: GainNode, type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, at = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // -------------------------------------------------------------------- sfx

  shot(tier: number): void {
    if (!this.ok('shot', tier === 4 ? 0.06 : tier === 5 ? 0.16 : 0.085)) return;
    const b = this.sfxBus;
    if (this.theme.shot === 'zap') {
      const f = 520 + tier * 130;
      this.tone(b, tier >= 5 ? 'sawtooth' : 'triangle', f * 1.6, f * 0.6, 0.09, 0.07);
    } else if (tier === 5) {
      this.noise(b, 'bandpass', 900, 200, 0.22, 0.22);
    } else if (tier === 6) {
      this.tone(b, 'sawtooth', 1500, 420, 0.1, 0.09);
    } else {
      this.noise(b, 'highpass', 1400 + tier * 250, 600, tier === 3 ? 0.1 : 0.05, tier === 3 ? 0.13 : 0.09);
      this.tone(b, 'square', 190 - tier * 12, 70, 0.05, 0.05);
    }
  }

  hit(): void {
    if (this.ok('hit', 0.05)) this.tone(this.sfxBus, 'square', 280 + Math.random() * 120, 140, 0.035, 0.035);
  }

  kill(big: boolean): void {
    if (!this.ok('kill', 0.045)) return;
    const f = big ? 150 : 320 + Math.random() * 160;
    this.tone(this.sfxBus, 'triangle', f, f * 0.4, big ? 0.22 : 0.09, big ? 0.3 : 0.12);
    if (big) this.noise(this.sfxBus, 'lowpass', 900, 150, 0.25, 0.2);
  }

  gate(good: boolean): void {
    if (!this.ok('gate', 0.1)) return;
    const root = midi(this.theme.root + 24);
    if (good) {
      [0, 4, 7, 12].forEach((s, i) => this.tone(this.sfxBus, 'triangle', root * Math.pow(2, s / 12), root * Math.pow(2, s / 12), 0.16, 0.2, i * 0.055));
    } else {
      this.tone(this.sfxBus, 'sawtooth', 300, 90, 0.32, 0.18);
      this.noise(this.sfxBus, 'lowpass', 700, 120, 0.25, 0.14);
    }
  }

  grow(): void {
    if (this.ok('grow', 0.07)) this.tone(this.sfxBus, 'sine', 880, 1320, 0.06, 0.09);
  }

  loss(): void {
    if (this.ok('loss', 0.09)) this.tone(this.sfxBus, 'sawtooth', 220, 110, 0.12, 0.14);
  }

  crate(reward: boolean): void {
    if (!this.ok('crate', 0.08)) return;
    this.noise(this.sfxBus, 'bandpass', 1800, 500, 0.16, 0.26);
    if (reward) {
      const root = midi(this.theme.root + 31);
      this.tone(this.sfxBus, 'triangle', root, root, 0.1, 0.16, 0.04);
      this.tone(this.sfxBus, 'triangle', root * 1.5, root * 1.5, 0.18, 0.16, 0.11);
    }
  }

  boom(): void {
    if (!this.ok('boom', 0.08)) return;
    this.noise(this.sfxBus, 'lowpass', 2200, 80, 0.5, 0.5);
    this.tone(this.sfxBus, 'sine', 140, 36, 0.45, 0.45);
  }

  weapon(): void {
    if (!this.ok('weapon', 0.2)) return;
    const root = midi(this.theme.root + 24);
    [0, 7, 12, 19, 24].forEach((s, i) => this.tone(this.sfxBus, 'square', root * Math.pow(2, s / 12), root * Math.pow(2, s / 12), 0.14, 0.11, i * 0.06));
  }

  bossIn(): void {
    if (!this.ok('boss', 0.5)) return;
    for (let i = 0; i < 3; i++) this.tone(this.sfxBus, 'sawtooth', 110, 104, 0.3, 0.22, i * 0.36);
  }

  /** A lane is about to be struck. */
  alarm(): void {
    if (!this.ok('alarm', 0.3)) return;
    for (let i = 0; i < 3; i++) this.tone(this.sfxBus, 'square', 880, 660, 0.13, 0.16, i * 0.17);
  }

  slam(): void {
    if (!this.ok('slam', 0.2)) return;
    this.noise(this.sfxBus, 'lowpass', 1400, 60, 0.7, 0.6);
    this.tone(this.sfxBus, 'sine', 90, 28, 0.6, 0.55);
  }

  /** Something bounced off armour or a shield. */
  clang(): void {
    if (!this.ok('clang', 0.09)) return;
    this.tone(this.sfxBus, 'triangle', 1500 + Math.random() * 300, 900, 0.07, 0.07);
  }

  win(): void {
    if (!this.ok('end', 0.5)) return;
    const root = midi(this.theme.root + 24);
    [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => this.tone(this.sfxBus, 'triangle', root * Math.pow(2, s / 12), root * Math.pow(2, s / 12), i === 6 ? 0.5 : 0.16, 0.2, i * 0.11));
  }

  lose(): void {
    if (!this.ok('end', 0.5)) return;
    const root = midi(this.theme.root + 12);
    [7, 3, 0, -5].forEach((s, i) => this.tone(this.sfxBus, 'sawtooth', root * Math.pow(2, s / 12), root * Math.pow(2, (s - 1) / 12), i === 3 ? 0.6 : 0.24, 0.16, i * 0.2));
  }

  click(): void {
    if (this.ok('click', 0.03)) this.tone(this.sfxBus, 'triangle', 660, 880, 0.05, 0.12);
  }

  coin(): void {
    if (!this.ok('coin', 0.06)) return;
    this.tone(this.sfxBus, 'square', 988, 988, 0.05, 0.08);
    this.tone(this.sfxBus, 'square', 1319, 1319, 0.12, 0.08, 0.05);
  }

  // ------------------------------------------------------------------ music

  private makePattern(): void {
    const rng = new Rng(hashStr(`music-${this.theme.root}-${this.theme.tempo}`));
    const len = this.theme.scale.length;
    this.lead = [];
    let deg = 0;
    for (let i = 0; i < STEPS * BARS; i++) {
      const strong = i % 4 === 0;
      if (rng.chance(strong ? 0.85 : 0.38)) {
        deg = Math.max(0, Math.min(len * 2 - 1, deg + rng.int(-2, 2)));
        this.lead.push(deg);
      } else {
        this.lead.push(-1);
      }
    }
  }

  private degree(deg: number): number {
    const sc = this.theme.scale;
    const oct = Math.floor(deg / sc.length);
    return sc[((deg % sc.length) + sc.length) % sc.length] + 12 * oct;
  }

  setMusic(mode: MusicMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === 'off') this.stopLoop();
    else if (this.ctx) this.startLoop();
  }

  private startLoop(): void {
    if (this.timer !== null || !this.ctx) return;
    this.nextT = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  private stopLoop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const tempo = this.theme.tempo * (this.mode === 'boss' ? 1.1 : this.mode === 'menu' ? 0.82 : 1);
    const stepDur = 60 / tempo / 4;
    // If the tab was asleep, skip ahead instead of playing a burst of old notes.
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.14) {
      this.playStep(this.step, this.nextT - ctx.currentTime, stepDur);
      this.step = (this.step + 1) % (STEPS * BARS);
      this.nextT += stepDur;
    }
  }

  private playStep(i: number, at: number, dur: number): void {
    const bus = this.musicBus;
    const s = i % STEPS;
    const bar = Math.floor(i / STEPS);
    const th = this.theme;
    const menu = this.mode === 'menu';
    const boss = this.mode === 'boss';
    const rootDeg = PROG[bar] + (boss ? 1 : 0);
    if (!menu) {
      if (s % 4 === 0) this.tone(bus, 'sine', 150, 42, 0.16, 0.9, at);
      if (s % 8 === 4) this.noise(bus, 'bandpass', 1900, 900, 0.11, 0.42, at);
      if (s % 2 === 1 || boss) this.noise(bus, 'highpass', 7000, 7000, 0.03, 0.16, at);
    }
    if (s % 2 === 0 && (!menu || s % 4 === 0)) {
      const f = midi(th.root + this.degree(rootDeg) + (s % 8 === 6 ? 12 : 0));
      this.tone(bus, th.bass, f, f, dur * (menu ? 3.4 : 1.7), 0.42, at);
    }
    const deg = this.lead[i];
    if (deg >= 0 && (!menu || s % 2 === 0)) {
      const f = midi(th.root + 24 + this.degree(deg + rootDeg));
      this.tone(bus, th.lead, f, f, dur * 1.8, menu ? 0.14 : 0.2, at);
    }
  }
}
