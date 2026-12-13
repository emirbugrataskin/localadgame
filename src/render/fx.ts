// Purely visual effects: particles, floating numbers, screen shake. They live
// outside the simulation so they can never change how a level plays out.

export interface Particle {
  kind: 'spark' | 'puff' | 'ring' | 'chunk';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

export interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
}

const MAX_PARTS = 420;

export class Fx {
  parts: Particle[] = [];
  texts: FloatText[] = [];
  shake = 0;
  flash = 0;
  flashColor = '#ffffff';

  private add(p: Particle): void {
    if (this.parts.length < MAX_PARTS) this.parts.push(p);
  }

  sparks(x: number, z: number, color: string, n: number, speed = 4): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.add({
        kind: 'spark', x, y: 0.7, z, vx: Math.cos(a) * v, vy: 1 + Math.random() * 3, vz: Math.sin(a) * v,
        life: 0, max: 0.2 + Math.random() * 0.2, size: 0.09 + Math.random() * 0.06, color,
      });
    }
  }

  chunks(x: number, z: number, color: string, n: number, speed = 5): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.8);
      this.add({
        kind: 'chunk', x, y: 0.6, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 5, vz: Math.sin(a) * v,
        life: 0, max: 0.45 + Math.random() * 0.3, size: 0.12 + Math.random() * 0.12, color,
      });
    }
  }

  puff(x: number, z: number, color: string, size: number): void {
    this.add({ kind: 'puff', x, y: 0.6, z, vx: 0, vy: 0.8, vz: 0, life: 0, max: 0.32, size, color });
  }

  ring(x: number, z: number, radius: number, color: string): void {
    this.add({ kind: 'ring', x, y: 0.05, z, vx: 0, vy: 0, vz: 0, life: 0, max: 0.38, size: radius, color });
  }

  text(x: number, z: number, text: string, color: string, size = 1, height = 2.2): void {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ x, y: height, z, text, color, size, life: 0, max: 0.95 });
  }

  boom(x: number, z: number, radius: number): void {
    this.ring(x, z, radius, '#ffffff');
    this.puff(x, z, '#ffb629', radius * 0.9);
    this.puff(x, z, '#ff5a1a', radius * 0.6);
    this.chunks(x, z, '#ffd98a', 8, 7);
    this.shake = Math.max(this.shake, 0.35);
  }

  screenFlash(color: string, amount: number): void {
    this.flashColor = color;
    this.flash = Math.max(this.flash, amount);
  }

  update(dt: number): void {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.parts[i] = this.parts[this.parts.length - 1];
        this.parts.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'chunk' || p.kind === 'spark') {
        p.vy -= 16 * dt;
        if (p.y < 0) {
          p.y = 0;
          p.vy *= -0.35;
        }
      }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt;
      t.y += dt * 1.6;
      if (t.life >= t.max) this.texts.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 2.2);
  }

  clear(): void {
    this.parts.length = 0;
    this.texts.length = 0;
    this.shake = 0;
    this.flash = 0;
  }
}
