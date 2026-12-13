import type { Theme } from './theme';

export const soldier: Theme = {
  id: 'soldier',
  name: 'Asker',
  desc: 'Asker birliği salgın sürüsüne karşı: zombiler, tazılar, dev mutantlar.',
  ui: { accent: '#ffb629', accent2: '#3fa7ff', ink: '#1a1d14', display: '"Big Shoulders Stencil Display"', text: '"Saira Condensed"', num: '"Big Shoulders Display"', caps: true },
  unitsName: 'asker',
  guardName: 'Zırhlı',
  enemyNames: { grunt: 'Zombi', runner: 'Tazı', brute: 'Dev Mutant', bomber: 'Kimyacı', boss: 'Sürü Lideri' },
  weapons: [
    { name: 'Tabanca', len: 0.28, color: '#2b2f36', tip: '#555c66', bullet: { kind: 'tracer', color: '#ffe9a3', glow: '#ffb629', len: 0.9, w: 0.07 } },
    { name: 'Tüfek', len: 0.5, color: '#2b2f36', tip: '#6b4a2b', bullet: { kind: 'tracer', color: '#fff3c4', glow: '#ff9d2e', len: 1.4, w: 0.08 } },
    { name: 'Pompalı', len: 0.46, color: '#3a2a1c', tip: '#8a8f98', bullet: { kind: 'tracer', color: '#ffd9b0', glow: '#ff6a3d', len: 0.7, w: 0.1 } },
    { name: 'Makineli', len: 0.58, color: '#22262b', tip: '#c9a227', bullet: { kind: 'tracer', color: '#fffbe0', glow: '#ffd23d', len: 1.6, w: 0.07 } },
    { name: 'Roketatar', len: 0.7, color: '#3d4a2c', tip: '#c0392b', bullet: { kind: 'rocket', color: '#e8e8e8', glow: '#ff7a1a', len: 0.8, w: 0.2 } },
    { name: 'Lazer', len: 0.62, color: '#dfe6ee', tip: '#35e0ff', bullet: { kind: 'beam', color: '#eaffff', glow: '#35e0ff', len: 3.2, w: 0.1 } },
  ],
  unit: {
    cloth: '#5f7d3a', clothDark: '#48602b', pack: '#3c4a25', skin: '#e9b98a',
    head: 'helmet', headColor: '#4d6630', headAccent: '#6f8f45', body: 'trim', weapon: 'gun',
  },
  enemies: {
    grunt: { shape: 'zombie', body: '#9db3a6', dark: '#586a63', belly: '#b9cbbd', eye: '#f6f1cf', size: 1, wide: 1, cloth: '#c4b89a', hair: '#3a2f2a' },
    runner: { shape: 'hound', body: '#a8685a', dark: '#6e4038', belly: '#d09a88', eye: '#ffe14a', size: 0.95, wide: 1, spikes: '#ece5d0' },
    brute: { shape: 'hulk', body: '#8f74a8', dark: '#5c4874', belly: '#b39ac8', eye: '#ffd84a', size: 1.35, wide: 1, cloth: '#3d4a5c', spikes: '#ece5d0', tusks: true },
    bomber: { shape: 'zombie', body: '#e8c62e', dark: '#a8891a', belly: '#f2dc6a', eye: '#ffffff', size: 1.08, wide: 1.05, cloth: '#e8c62e', mask: '#22303a', bomb: '#3f8f52' },
    boss: {
      shape: 'hulk', body: '#5d6676', dark: '#353b48', belly: '#7e899c', eye: '#ff4d4d', size: 2.5, wide: 1.05, cloth: '#272c36',
      spikes: '#ece5d0', horns: '#ece5d0', tusks: true, glow: '#ff6a2e',
    },
  },
  guard: { kind: 'heavy', body: '#566540', dark: '#343f26', accent: '#ffb629', glow: '#ffd98a' },
  barricade: { kind: 'sandbag', c1: '#c2ad80', c2: '#93805a', c3: '#5a6a3a' },
  crate: { kind: 'box', c1: '#6d7f45', c2: '#4b5a2d', c3: '#f2e3a0' },
  barrel: { kind: 'barrel', c1: '#d13b2e', c2: '#8f231a', c3: '#ffd23d' },
  biomes: [
    {
      name: 'Çöl', skyTop: '#5fb4f0', skyBot: '#ffe2b0', ground: '#e3c489', groundAlt: '#d9b877',
      road: '#8f8a80', roadAlt: '#878278', edge: '#f4efe6', line: '#f4efe6',
      decor: [{ t: 'cactus', c1: '#5c9a4a', c2: '#437536', h: 2.4 }, { t: 'rock', c1: '#b99b6b', c2: '#9a7f55', h: 1.2 }, { t: 'bush', c1: '#a8a04a', c2: '#8a8338', h: 0.9 }],
    },
    {
      name: 'Orman', skyTop: '#4aa3e8', skyBot: '#d6f0ff', ground: '#6fb04f', groundAlt: '#66a548',
      road: '#8a8378', roadAlt: '#827b70', edge: '#efe9dc', line: '#efe9dc',
      decor: [{ t: 'tree', c1: '#3f8a3a', c2: '#6b4a2b', h: 3.6 }, { t: 'pine', c1: '#2f6f3a', c2: '#5a3d24', h: 4.2 }, { t: 'bush', c1: '#4f9a40', c2: '#3d7a32', h: 1 }, { t: 'rock', c1: '#9aa0a6', c2: '#7b8187', h: 1 }],
    },
    {
      name: 'Kar', skyTop: '#7fb6e6', skyBot: '#eef6ff', ground: '#eef3f8', groundAlt: '#e2e9f0',
      road: '#8b9099', roadAlt: '#838892', edge: '#ffffff', line: '#ffffff',
      decor: [{ t: 'pine', c1: '#3d7a63', c2: '#5a3d24', h: 4 }, { t: 'rock', c1: '#aab4c0', c2: '#8a94a0', h: 1.1 }, { t: 'pine', c1: '#4c8f78', c2: '#5a3d24', h: 3 }],
    },
    {
      name: 'Gece', skyTop: '#0d1b3d', skyBot: '#3a4a7a', ground: '#27405a', groundAlt: '#233a52',
      road: '#4a5060', roadAlt: '#444a59', edge: '#aab6d6', line: '#aab6d6',
      decor: [{ t: 'ruin', c1: '#5a6478', c2: '#3f4758', h: 3 }, { t: 'tree', c1: '#2a4f5a', c2: '#2d2a33', h: 3.4 }, { t: 'rock', c1: '#55607a', c2: '#3f4860', h: 1.1 }],
    },
  ],
  audio: { root: 45, scale: [0, 3, 5, 7, 10], tempo: 132, lead: 'square', bass: 'sawtooth', shot: 'gun' },
};
