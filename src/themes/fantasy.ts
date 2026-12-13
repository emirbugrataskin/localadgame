import type { Theme } from './theme';

export const fantasy: Theme = {
  id: 'fantasy',
  name: 'Fantastik',
  desc: 'Büyücü birliği, goblin ve ogre orduları.',
  ui: { accent: '#eebb4d', accent2: '#5ee0c0', ink: '#241634', display: '"Grenze Gotisch"', text: '"Grenze"', num: '"Grenze Gotisch"', caps: false },
  unitsName: 'büyücü',
  guardName: 'Golem',
  enemyNames: { grunt: 'Goblin', runner: 'Kurt Binici', brute: 'Ogre', bomber: 'Barut Goblini', boss: 'Karanlık Lord' },
  weapons: [
    { name: 'Kıvılcım', len: 0.7, color: '#7a5a3a', tip: '#ffe27a', bullet: { kind: 'orb', color: '#fff6c2', glow: '#ffc83d', len: 0.5, w: 0.12 } },
    { name: 'Buz Oku', len: 0.78, color: '#7a5a3a', tip: '#8fe3ff', bullet: { kind: 'tracer', color: '#eaffff', glow: '#5cc8ff', len: 1.3, w: 0.09 } },
    { name: 'Diken Saçması', len: 0.78, color: '#5a4a2a', tip: '#8fe07a', bullet: { kind: 'orb', color: '#e6ffd6', glow: '#62d14a', len: 0.4, w: 0.11 } },
    { name: 'Rüzgar Hançeri', len: 0.84, color: '#8a8f98', tip: '#e0f0ff', bullet: { kind: 'tracer', color: '#ffffff', glow: '#a8d8ff', len: 1.5, w: 0.07 } },
    { name: 'Ateş Topu', len: 0.9, color: '#5a2a1c', tip: '#ff7a2e', bullet: { kind: 'rocket', color: '#ffd9a0', glow: '#ff5a1a', len: 0.7, w: 0.26 } },
    { name: 'Yıldırım', len: 0.96, color: '#3a2f6a', tip: '#d6a8ff', bullet: { kind: 'beam', color: '#f6eaff', glow: '#b06bff', len: 3.2, w: 0.1 } },
  ],
  unit: {
    cloth: '#5a4bb0', clothDark: '#43378a', pack: '#3a2f78', skin: '#f0c9a0',
    head: 'hat', headColor: '#4a3c9c', headAccent: '#ffc83d', body: 'robe', weapon: 'staff',
  },
  enemies: {
    grunt: { shape: 'goblin', body: '#6fbf5a', dark: '#4a8a3c', belly: '#9bdc82', eye: '#ffef5c', size: 0.95, wide: 1, ears: true, rags: '#7a4a2a' },
    runner: { shape: 'hound', body: '#8a8f9c', dark: '#565b6a', belly: '#c2c6d0', eye: '#ffd84a', size: 0.95, wide: 1, rider: '#6fbf5a' },
    brute: { shape: 'goblin', body: '#b8845a', dark: '#8a5f3c', belly: '#d6a87e', eye: '#ffffff', size: 2, wide: 1.3, tusks: true, horns: '#efe6d0', rags: '#5a3d24', club: '#6b4a2b' },
    bomber: { shape: 'goblin', body: '#5fae8a', dark: '#3f7d62', belly: '#8fd0b0', eye: '#ffffff', size: 1.05, wide: 1.05, ears: true, bomb: '#3a2a20' },
    boss: {
      shape: 'lord', body: '#4a2560', dark: '#231230', belly: '#7a4a94', eye: '#ff6a3d', size: 2.2, wide: 1,
      horns: '#d9d0bc', crown: '#eebb4d', glow: '#b06bff', cloth: '#8a2136',
    },
  },
  guard: { kind: 'golem', body: '#93897a', dark: '#5f574c', accent: '#5ee0c0', glow: '#5ee0c0' },
  barricade: { kind: 'palisade', c1: '#8a5a2e', c2: '#5f3d1e', c3: '#d6c08a' },
  crate: { kind: 'chest', c1: '#8a5a2e', c2: '#5f3d1e', c3: '#ffc83d' },
  barrel: { kind: 'potion', c1: '#ff5a8a', c2: '#b02a5a', c3: '#fff0a0' },
  biomes: [
    {
      name: 'Çayır', skyTop: '#6ab8f0', skyBot: '#e6f7d6', ground: '#86c45a', groundAlt: '#7cba52',
      road: '#c9a878', roadAlt: '#c2a070', edge: '#f6e8c8', line: '#f6e8c8',
      decor: [{ t: 'tree', c1: '#4f9a40', c2: '#6b4a2b', h: 3.4 }, { t: 'bush', c1: '#5fb04f', c2: '#4a8f3e', h: 1 }, { t: 'rock', c1: '#a8a8a0', c2: '#8a8a82', h: 1 }, { t: 'mushroom', c1: '#e0503d', c2: '#f4ead8', h: 1.3 }],
    },
    {
      name: 'Büyülü Orman', skyTop: '#2a1f5a', skyBot: '#8a5fb8', ground: '#3d5a6a', groundAlt: '#375262',
      road: '#6a6088', roadAlt: '#625880', edge: '#d6b8ff', line: '#d6b8ff',
      decor: [{ t: 'mushroom', c1: '#b06bff', c2: '#e6d6ff', h: 2.6 }, { t: 'pine', c1: '#2f5f6a', c2: '#3a2a3f', h: 4.2 }, { t: 'crystal', c1: '#5ee0c0', c2: '#2fa88f', h: 1.8 }],
    },
    {
      name: 'Kül Diyarı', skyTop: '#2b1512', skyBot: '#c2542a', ground: '#4a3530', groundAlt: '#43302b',
      road: '#6a5650', roadAlt: '#624f49', edge: '#ffb07a', line: '#ffb07a',
      decor: [{ t: 'rock', c1: '#5a4540', c2: '#3f302c', h: 1.6 }, { t: 'ruin', c1: '#6a5650', c2: '#4a3a36', h: 3 }, { t: 'crystal', c1: '#ff7a2e', c2: '#c2441a', h: 1.5 }],
    },
    {
      name: 'Buzul', skyTop: '#5a9ad6', skyBot: '#e6f6ff', ground: '#dcecf6', groundAlt: '#d0e2ee',
      road: '#9ab0c4', roadAlt: '#92a8bc', edge: '#ffffff', line: '#ffffff',
      decor: [{ t: 'crystal', c1: '#8fe3ff', c2: '#5cb8e0', h: 2.2 }, { t: 'pine', c1: '#4c8f8a', c2: '#4a3a30', h: 3.8 }, { t: 'rock', c1: '#b8c8d6', c2: '#98a8b6', h: 1.1 }],
    },
  ],
  audio: { root: 50, scale: [0, 2, 3, 7, 8], tempo: 116, lead: 'triangle', bass: 'triangle', shot: 'zap' },
};
