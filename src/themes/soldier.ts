import type { Theme } from './theme';

export const soldier: Theme = {
  id: 'soldier',
  name: 'Asker',
  desc: 'Sade asker birliği, mutant sürüleri.',
  ui: { accent: '#ffb629', accent2: '#3fa7ff', ink: '#14202b' },
  unitsName: 'asker',
  enemyNames: { grunt: 'Mutant', runner: 'Koşucu', brute: 'Dev', bomber: 'Bombacı', boss: 'Sürü Lideri' },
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
    grunt: { body: '#7fae5a', dark: '#567a3b', belly: '#a5cc7d', eye: '#fff36b', size: 1, wide: 1, rags: '#6b5a48' },
    runner: { body: '#d9a441', dark: '#a8752a', belly: '#edc878', eye: '#ffffff', size: 0.92, wide: 0.82, ears: true },
    brute: { body: '#8d5aa8', dark: '#5f3a78', belly: '#b085c7', eye: '#ffd84a', size: 1.9, wide: 1.25, spikes: '#e8e2d0', tusks: true },
    bomber: { body: '#d9574a', dark: '#9c352b', belly: '#ef8a7c', eye: '#ffffff', size: 1.1, wide: 1.05, bomb: '#2a2a30' },
    boss: { body: '#4a5568', dark: '#2a303d', belly: '#6c7a92', eye: '#ff4d4d', size: 3.6, wide: 1.3, horns: '#e8e2d0', spikes: '#e8e2d0', tusks: true, crown: '#ffc83d' },
  },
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
