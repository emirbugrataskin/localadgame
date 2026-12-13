import './ui/style.css';
import { registerSW } from 'virtual:pwa-register';
import { GameAudio } from './audio/audio';
import { randomSeed } from './core/rng';
import { UPGRADES, exportCode, freshSave, importCode, loadSave, storeSave, upgradeCost, world, type Save } from './core/save';
import { getLevel } from './gen/cache';
import { UNLOCKS, isBossLevel, tierUnlockLevel } from './gen/level';
import { Fx } from './render/fx';
import { GATE_COLORS, Renderer, opCaption, opText, rewardText } from './render/renderer';
import { buildSprites } from './render/sprites';
import { botSteer } from './sim/bot';
import { Sim } from './sim/sim';
import { BASE_SOLDIERS, DT, ROAD_HALF, type LevelDef, type SimCfg, type SimEvent } from './sim/types';
import { THEMES, themeById } from './themes';
import type { Theme } from './themes/theme';

registerSW({ immediate: true });

const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const stage = el('stage');
const canvas = el<HTMLCanvasElement>('game');
const hud = el('hud');
const screen = el('screen');
const card = el('card');

let save: Save = loadSave();
let theme: Theme = themeById(save.theme);
const renderer = new Renderer(canvas, theme);
const fx = new Fx();
const audio = new GameAudio(theme.audio);
audio.setEnabled(save.sfx, save.music);

type Mode = 'menu' | 'card' | 'play' | 'pause' | 'ending' | 'result';
let mode: Mode = 'menu';
let sim: Sim | null = null;
let demo = true;
let levelN = world(save).level;
let aim = 0;
let keyDir = 0;
let endTimer = 0;
let cardTimer = 0;
let toastTimer = 0;
let hintOn = false;
let time = 0;
let autoPlay = false; // debug: let the bot steer a real level
let timeScale = 1; // debug: fast-forward

const INTROS: Record<number, string> = {
  [UNLOCKS.sub]: 'Eksi kapılar ve sandıklar. Sandığı vurup kır, içindekini al.',
  [UNLOCKS.runner]: 'Koşucular: hızlı gelirler, erken vur.',
  [UNLOCKS.mul]: 'Çarpan kapıları: ×2 mi, artı mı? Ordun büyüdükçe çarpan kazanır.',
  5: 'Boss bölümü. Birlik durur; lider düşene kadar ateş et.',
  [UNLOCKS.barrel]: 'Patlayıcı variller ve güç kapıları: atış hızı ve hasar.',
  [UNLOCKS.hold]: 'Savunma bölgesi: birlik yavaşlar, dalgalar üstüne koşar.',
  [UNLOCKS.brute]: 'İri düşmanlar: yavaş ama dayanıklı. Ateşi üstlerine topla.',
  [UNLOCKS.grow]: 'Büyüyen kapılar: kapıya ateş ettikçe değeri artar.',
  [UNLOCKS.moving]: 'Hareketli kapılar: doğru kapıyı yakala.',
  [UNLOCKS.bomber]: 'Bombacılar: patlayınca yanındakilere de zarar verir.',
};

function introFor(n: number): string {
  const parts: string[] = [];
  if (INTROS[n]) parts.push(INTROS[n]);
  for (let t = 2; t <= theme.weapons.length; t++) {
    if (tierUnlockLevel(t) === n) parts.push(`Yeni silah sandıklarda: ${theme.weapons[t - 1].name}.`);
  }
  return parts.join(' ');
}

function simCfg(): SimCfg {
  return {
    startSoldiers: BASE_SOLDIERS + save.up.sol,
    dmgMul: 1 + 0.04 * save.up.dmg,
    rateMul: 1 + 0.03 * save.up.rate,
  };
}

function applyTheme(): void {
  theme = themeById(save.theme);
  const s = document.documentElement.style;
  s.setProperty('--accent', theme.ui.accent);
  s.setProperty('--accent2', theme.ui.accent2);
  s.setProperty('--ink', theme.ui.ink);
  renderer.setTheme(theme);
  audio.setTheme(theme.audio);
}

function persist(): void {
  storeSave(save);
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const starsHtml = (n: number, cls = ''): string => `<div class="stars ${cls}">${[1, 2, 3].map((i) => (i <= n ? '<b>★</b>' : '★')).join('')}</div>`;

// ------------------------------------------------------------------ screens

function show(html: string, solid = false): void {
  screen.innerHTML = html;
  screen.className = solid ? 'solid' : '';
  screen.hidden = false;
  screen.scrollTop = 0;
}

function startDemo(): void {
  demo = true;
  fx.clear();
  sim = new Sim(getLevel(save.seed, Math.min(levelN, world(save).level)), simCfg());
}

function showMenu(): void {
  mode = 'menu';
  hud.hidden = true;
  card.hidden = true;
  audio.setMusic('menu');
  const w = world(save);
  if (levelN > w.level) levelN = w.level;
  if (!demo || !sim || sim.def.n !== levelN || sim.def.seed !== save.seed) startDemo();
  const st = w.stars[levelN - 1] ?? 0;
  const biome = theme.biomes[Math.floor((levelN - 1) / 10) % theme.biomes.length].name;
  const sub = [biome, isBossLevel(levelN) ? 'BOSS' : '', levelN < w.level ? 'tekrar' : ''].filter(Boolean).join(' · ');
  show(`
    <div class="row spread">
      <div class="coin-pill"><i class="coin"></i><span>${save.coins}</span></div>
      <div class="foot" style="margin:0">Dünya: ${esc(save.seed)}</div>
    </div>
    <h1 class="title">REKLAM<span>SIZ</span></h1>
    <p class="tagline">Reklamdaki oyun. Bu sefer gerçekten oynanıyor.</p>
    <div class="level-pick">
      <div class="row">
        <button class="arrow" data-act="prev" ${levelN <= 1 ? 'disabled' : ''} aria-label="Önceki bölüm">◀</button>
        <div class="grow">
          <div class="num">BÖLÜM ${levelN}</div>
          <div class="sub">${esc(sub)}</div>
          ${starsHtml(st)}
        </div>
        <button class="arrow" data-act="next" ${levelN >= w.level ? 'disabled' : ''} aria-label="Sonraki bölüm">▶</button>
      </div>
      <div class="gap"></div>
      <button class="btn primary" data-act="play">OYNA</button>
    </div>
    <div class="nav">
      <button class="btn small" data-act="upgrades">Yükselt</button>
      <button class="btn small" data-act="themes">Tema</button>
      <button class="btn small" data-act="settings">Ayarlar</button>
    </div>`);
}

function header(title: string): string {
  return `<div class="row head"><button class="back" data-act="menu" aria-label="Geri">←</button><h2 class="grow">${title}</h2>
    <div class="coin-pill"><i class="coin"></i><span>${save.coins}</span></div></div>`;
}

function showUpgrades(): void {
  const rows = UPGRADES.map((d) => {
    const lvl = save.up[d.id];
    const maxed = lvl >= d.max;
    const cost = upgradeCost(d, lvl);
    const pips = Array.from({ length: d.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    return `<div class="panel up"><div class="row">
      <div class="grow"><div class="name">${d.name}</div><div class="desc">${d.desc} · ${d.effect(lvl)}${maxed ? '' : ` → ${d.effect(lvl + 1)}`}</div>
      <div class="pips">${pips}</div></div>
      <button class="buy" data-act="buy" data-id="${d.id}" ${maxed || save.coins < cost ? 'disabled' : ''}>${maxed ? 'TAM' : `<i class="coin"></i>${cost}`}</button>
    </div></div>`;
  }).join('');
  show(`${header('Yükseltmeler')}${rows}
    <p class="foot">Yükseltmeler kalıcıdır ve küçük bir avantaj verir. Bölümler onlarsız da geçilecek şekilde ayarlanır.</p>`, true);
}

function showThemes(): void {
  const cards = THEMES.map((t) => `<button class="panel theme-card ${t.id === save.theme ? 'on' : ''}" data-act="theme" data-id="${t.id}">
      <canvas width="168" height="168" data-preview="${t.id}"></canvas>
      <div><b>${t.name}</b><span>${t.desc}</span></div></button>`).join('');
  show(`${header('Tema')}${cards}<p class="foot">Tema yalnızca görünüşü ve sesi değiştirir; bölümler aynı kalır.</p>`, true);
  for (const c of Array.from(screen.querySelectorAll<HTMLCanvasElement>('canvas[data-preview]'))) {
    const t = themeById(c.dataset.preview!);
    const sp = buildSprites(t);
    const g = c.getContext('2d')!;
    const b = t.biomes[0];
    g.fillStyle = b.skyBot;
    g.fillRect(0, 0, 168, 168);
    g.fillStyle = b.ground;
    g.fillRect(0, 70, 168, 98);
    g.fillStyle = b.road;
    g.fillRect(24, 70, 120, 98);
    const u = sp.unit[1][0];
    const e = sp.enemy.grunt[1];
    const k = 46;
    g.drawImage(e.img, 112 - e.ax * k, 96 - e.ay * k, e.w * k, e.h * k);
    g.drawImage(u.img, 58 - u.ax * k * 1.2, 156 - u.ay * k * 1.2, u.w * k * 1.2, u.h * k * 1.2);
  }
}

function showSettings(msg = ''): void {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  show(`${header('Ayarlar')}
    <div class="panel stack">
      <div class="row spread"><span class="label">Ses efektleri</span><button class="toggle ${save.sfx ? 'on' : ''}" data-act="sfx" aria-label="Ses efektleri"></button></div>
      <div class="row spread"><span class="label">Müzik</span><button class="toggle ${save.music ? 'on' : ''}" data-act="music" aria-label="Müzik"></button></div>
    </div>
    <div class="panel">
      <h3>Dünya tohumu</h3>
      <div class="seed">${esc(save.seed)}</div>
      <p>Bütün bölümler bu tohumdan üretilir. Aynı tohum her cihazda aynı bölümleri verir. Her tohumun ilerlemesi ayrı tutulur.</p>
      <div class="row"><input type="text" id="seed-in" maxlength="24" placeholder="Yeni tohum" autocomplete="off" autocapitalize="characters" spellcheck="false" />
      <button class="btn small" style="width:auto" data-act="seed-rand">Rastgele</button></div>
      <div class="gap"></div>
      <button class="btn small blue" data-act="seed-set">Tohumu değiştir</button>
    </div>
    <div class="panel">
      <h3>Cihazlar arası aktarım</h3>
      <p>Sunucu yok: ilerlemeni bir kod olarak kopyala, diğer cihazda yapıştır.</p>
      <button class="btn small" data-act="export">Kodu kopyala</button>
      <div class="gap"></div>
      <textarea id="code-in" placeholder="Kodu buraya yapıştır" spellcheck="false"></textarea>
      <div class="gap"></div>
      <button class="btn small blue" data-act="import">Koddan yükle</button>
      <p class="msg" id="msg">${esc(msg)}</p>
    </div>
    <div class="panel">
      <h3>Telefonda aç</h3>
      <p>${standalone ? 'Uygulama olarak çalışıyor.' : 'iPhone: bu adresi Safari’de aç, Paylaş → Ana Ekrana Ekle. Sonrasında internetsiz çalışır.'}</p>
      <button class="btn small" data-act="qr">QR kodu göster</button>
      <div id="qr"></div>
    </div>
    <div class="panel">
      <h3>Sıfırla</h3>
      <button class="btn small danger" data-act="reset">Bütün ilerlemeyi sil</button>
    </div>`, true);
}

function showPause(): void {
  mode = 'pause';
  audio.setMusic('off');
  show(`<div class="result"><h1>DURAKLATILDI</h1><div class="gap"></div><div class="gap"></div>
    <div class="stack"><button class="btn primary" data-act="resume">DEVAM</button>
    <button class="btn" data-act="retry">Baştan başla</button>
    <button class="btn" data-act="menu">Menü</button></div></div>`);
}

interface Outcome {
  won: boolean;
  coins: number;
  stars: number;
  first: boolean;
}

function showResult(o: Outcome): void {
  mode = 'result';
  hud.hidden = true;
  audio.setMusic('menu');
  const s = sim!;
  const pct = Math.min(100, Math.round((s.z / s.def.length) * 100));
  show(`<div class="result">
    <h1 class="${o.won ? 'win' : 'lose'}">${o.won ? 'BÖLÜM GEÇİLDİ' : 'BİRLİK DÜŞTÜ'}</h1>
    ${o.won ? starsHtml(o.stars, 'big') : `<p class="tagline">Bölüm ${s.def.n} · yolun %${pct} kadarı</p>`}
    <div class="gap"></div>
    <div class="panel">
      ${o.won ? `<div class="stat"><span>Kalan ${theme.unitsName}</span><b>${s.n}</b></div>` : ''}
      <div class="stat"><span>En kalabalık an</span><b>${s.peak}</b></div>
      <div class="stat"><span>Yok edilen düşman</span><b>${s.kills}</b></div>
      <div class="stat"><span>Kazanılan altın${o.won && !o.first ? ' (tekrar)' : ''}</span><b>+${o.coins}</b></div>
    </div>
    <div class="stack">
      ${o.won ? '<button class="btn primary" data-act="next-level">SONRAKİ BÖLÜM</button>' : '<button class="btn primary" data-act="retry">TEKRAR DENE</button>'}
      ${o.won ? '<button class="btn" data-act="retry">Tekrar oyna</button>' : ''}
      <button class="btn" data-act="upgrades">Yükselt</button>
      <button class="btn" data-act="menu">Menü</button>
    </div></div>`);
}

// ------------------------------------------------------------------- flow

function startLevel(n: number): void {
  levelN = n;
  show('<div class="loading">Bölüm hazırlanıyor…</div>');
  // Let the message paint before the tuner blocks the thread for a moment.
  window.setTimeout(() => {
    let def: LevelDef;
    try {
      def = getLevel(save.seed, n);
    } catch (err) {
      console.error(err);
      showMenu();
      return;
    }
    demo = false;
    fx.clear();
    sim = new Sim(def, simCfg());
    aim = 0;
    screen.hidden = true;
    hud.hidden = false;
    el('hud-level').textContent = `BÖLÜM ${n}`;
    el('hud-boss').hidden = true;
    el('hud-toast').hidden = true;
    el('hud-boss-name').textContent = theme.enemyNames.boss;
    hintOn = n <= 2;
    el('hud-hint').hidden = !hintOn;
    const intro = save.seen.includes(n) ? '' : introFor(n);
    if (intro) {
      save.seen.push(n);
      persist();
    }
    const biome = theme.biomes[def.biome % theme.biomes.length].name;
    card.innerHTML = `${def.boss ? '<div class="tag">BOSS</div>' : ''}<h1>BÖLÜM ${n}</h1><small>${esc(biome)}</small>
      ${intro ? `<div class="new"><b>YENİ</b><span>${esc(intro)}</span></div><small>devam etmek için dokun</small>` : ''}`;
    card.hidden = false;
    cardTimer = intro ? 6 : 1.1;
    lastHud = '';
    updateHud();
    mode = 'card';
    audio.setMusic('play');
  }, 40);
}

function beginPlay(): void {
  card.hidden = true;
  mode = 'play';
}

function finish(): void {
  const s = sim!;
  const def = s.def;
  const w = world(save);
  const won = s.status === 'won';
  const mul = 1 + 0.1 * save.up.coin;
  const first = def.n >= w.level;
  let coins: number;
  let stars = 0;
  if (won) {
    stars = s.n >= def.par * 0.8 ? 3 : s.n >= def.par * 0.4 ? 2 : 1;
    coins = Math.round((def.coinBase * (first ? 1 : 0.5) + s.coins) * mul);
    w.stars[def.n - 1] = Math.max(w.stars[def.n - 1] ?? 0, stars);
    for (let i = 0; i < def.n; i++) w.stars[i] ??= 0;
    if (first) w.level = def.n + 1;
    // Prepare the next level while the result screen is up.
    window.setTimeout(() => getLevel(save.seed, def.n + 1), 700);
  } else {
    coins = Math.round(def.coinBase * 0.25 * Math.min(1, s.z / def.length) * mul);
  }
  save.coins += coins;
  persist();
  showResult({ won, coins, stars, first });
}

function toast(text: string): void {
  const t = el('hud-toast');
  t.textContent = text;
  t.hidden = false;
  // Restart the pop animation.
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  toastTimer = 2.4;
}

function handle(e: SimEvent): void {
  const s = sim!;
  const loud = !demo;
  switch (e.t) {
    case 'shot':
      if (loud) audio.shot(s.tier);
      break;
    case 'hit':
      if (Math.random() < 0.6) fx.sparks(e.x, e.z, '#ffffff', e.big ? 3 : 2, e.big ? 6 : 3);
      if (loud) audio.hit();
      break;
    case 'kill': {
      const st = theme.enemies[e.kind];
      fx.puff(e.x, e.z, st.body, 0.7 * st.size);
      fx.chunks(e.x, e.z, st.dark, e.kind === 'grunt' || e.kind === 'runner' ? 3 : 8, 4 + st.size);
      if (loud) audio.kill(e.kind === 'brute' || e.kind === 'boss');
      break;
    }
    case 'gate': {
      const col = e.op.t === 'rate' || e.op.t === 'dmg' ? GATE_COLORS.buff : e.good ? GATE_COLORS.good : GATE_COLORS.bad;
      const cap = opCaption(e.op);
      fx.text(s.x, s.z + 1, cap ? `${cap} ${opText(e.op)}` : opText(e.op), col, cap ? 0.9 : 1.5, 3.6);
      fx.screenFlash(col, 0.22);
      if (loud) audio.gate(e.good);
      break;
    }
    case 'grow':
      fx.sparks(e.x, e.z, '#ffffff', 2);
      if (loud) audio.grow();
      break;
    case 'loss':
      fx.text(e.x, e.z + 0.5, `−${e.v}`, '#ff6b5e', 0.95);
      fx.chunks(e.x, e.z, theme.unit.cloth, Math.min(10, 2 + e.v), 4);
      fx.shake = Math.max(fx.shake, 0.22);
      if (loud) audio.loss();
      break;
    case 'crate':
      fx.chunks(e.x, e.z, theme.crate.c1, 10, 6);
      fx.puff(e.x, e.z, theme.crate.c3, 1.1);
      if (e.reward) fx.text(e.x, e.z, rewardText(e.reward), '#ffffff', 1.05);
      if (loud) {
        audio.crate(!!e.reward);
        if (e.reward?.t === 'coins') audio.coin();
      }
      break;
    case 'boom':
      fx.boom(e.x, e.z, e.radius);
      if (loud) audio.boom();
      break;
    case 'weapon':
      if (loud) {
        toast(`YENİ SİLAH · ${theme.weapons[e.tier - 1].name}`);
        audio.weapon();
      }
      fx.screenFlash('#b06bff', 0.25);
      break;
    case 'hold':
      if (loud) toast('SAVUNMA · yerini koru');
      break;
    case 'bossIn':
      if (loud) {
        toast(`${theme.enemyNames.boss} geliyor!`);
        audio.bossIn();
        audio.setMusic('boss');
        el('hud-boss').hidden = false;
      }
      break;
    case 'bossDead':
      for (let i = 0; i < 4; i++) fx.boom(e.x + (Math.random() * 4 - 2), e.z + (Math.random() * 3 - 1.5), 3);
      fx.shake = 0.8;
      if (loud) {
        el('hud-boss').hidden = true;
        audio.setMusic('play');
      }
      break;
  }
}

let lastHud = '';
function updateHud(): void {
  const s = sim!;
  el('hud-progress').style.width = `${Math.min(100, (s.z / s.def.length) * 100).toFixed(1)}%`;
  const buffs: string[] = [];
  if (s.rateBuff > 1.001) buffs.push(`hız ×${s.rateBuff.toFixed(2)}`);
  if (s.dmgBuff > 1.001) buffs.push(`hasar ×${s.dmgBuff.toFixed(2)}`);
  const key = `${s.tier}|${buffs.join(' ')}|${s.coins}`;
  if (key !== lastHud) {
    lastHud = key;
    el('hud-weapon').textContent = theme.weapons[s.tier - 1].name;
    el('hud-buffs').textContent = buffs.join(' · ');
    el('hud-coins').textContent = String(save.coins + s.coins);
  }
  if (s.boss) el('hud-boss-hp').style.width = `${Math.max(0, (s.boss.hp / s.boss.maxHp) * 100).toFixed(1)}%`;
}

// ------------------------------------------------------------------- loop

let acc = 0;
let lastT = performance.now();

function frame(now: number): void {
  // One bad frame must never stop the game loop.
  try {
    tick(now);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}

function tick(now: number): void {
  // Frame timestamps can run slightly behind performance.now(); never go backwards.
  const dt = Math.max(0, Math.min(0.1, (now - lastT) / 1000));
  lastT = now;
  time += dt;
  renderer.resize();

  if (mode === 'card') {
    cardTimer -= dt;
    if (cardTimer <= 0) beginPlay();
  }
  const running = sim && (mode === 'play' || mode === 'ending' || (demo && (mode === 'menu' || mode === 'card')));
  if (sim && running) {
    acc += dt * timeScale;
    while (acc >= DT) {
      acc -= DT;
      if (demo) {
        botSteer(sim, 'good');
      } else {
        if (keyDir !== 0) aim = Math.max(-ROAD_HALF, Math.min(ROAD_HALF, aim + keyDir * 13 * DT));
        if (autoPlay) botSteer(sim, 'good');
        else sim.targetX = aim;
      }
      sim.step();
      if (sim.events.length) {
        for (const e of sim.events) handle(e);
        sim.events.length = 0;
      }
      if (sim.status !== 'run') break;
    }
    fx.update(dt);
    if (demo && sim.status !== 'run') {
      endTimer += dt;
      if (endTimer > 1.5) {
        endTimer = 0;
        startDemo();
      }
    } else if (mode === 'play' && sim.status !== 'run') {
      mode = 'ending';
      endTimer = sim.status === 'won' ? 1.1 : 1.3;
      if (sim.status === 'won') {
        audio.win();
        fx.screenFlash('#ffffff', 0.3);
      } else {
        audio.lose();
        fx.shake = 0.6;
      }
    } else if (mode === 'ending') {
      endTimer -= dt;
      if (endTimer <= 0) finish();
    }
    if (!demo) updateHud();
  } else {
    acc = 0;
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) el('hud-toast').hidden = true;
  }
  if (sim) renderer.draw(sim, fx, time, dt);
}

// ------------------------------------------------------------------ input

function stopHint(): void {
  if (hintOn) {
    hintOn = false;
    el('hud-hint').hidden = true;
  }
}

let dragId = -1;
let dragX = 0;
stage.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (mode === 'card') {
    beginPlay();
    return;
  }
  if (mode !== 'play' || (e.target as HTMLElement).closest('button')) return;
  dragId = e.pointerId;
  dragX = e.clientX;
  stopHint();
});
stage.addEventListener('pointermove', (e) => {
  if (mode !== 'play') return;
  const r = stage.getBoundingClientRect();
  if (e.pointerType === 'mouse') {
    // A mouse steers by position: the squad follows the cursor.
    aim = ((e.clientX - r.left) / r.width - 0.5) * ROAD_HALF * 2 * 1.08;
    stopHint();
  } else if (e.pointerId === dragId) {
    aim = Math.max(-ROAD_HALF, Math.min(ROAD_HALF, aim + ((e.clientX - dragX) / r.width) * ROAD_HALF * 2 * 1.3));
    dragX = e.clientX;
  }
});
const endDrag = (e: PointerEvent): void => {
  if (e.pointerId === dragId) dragId = -1;
};
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

const held = new Set<string>();
function keys(): void {
  keyDir = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);
  if (keyDir !== 0) stopHint();
}
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).matches('input, textarea')) return;
  audio.unlock();
  held.add(e.code);
  keys();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') showPause();
    else if (mode === 'pause') act('resume');
  } else if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault();
    if (mode === 'menu' && !screen.classList.contains('solid')) act('play');
    else if (mode === 'card') beginPlay();
    else if (mode === 'pause') act('resume');
    else if (mode === 'result') act(sim?.status === 'won' ? 'next-level' : 'retry');
  }
});
window.addEventListener('keyup', (e) => {
  held.delete(e.code);
  keys();
});
window.addEventListener('blur', () => {
  held.clear();
  keys();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mode === 'play') showPause();
    audio.suspend();
  } else {
    lastT = performance.now();
  }
});

// Block pinch-zoom and double-tap zoom, which iOS still allows in places.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ---------------------------------------------------------------- actions

let resetArmed = false;

function act(name: string, target?: HTMLElement): void {
  const w = world(save);
  switch (name) {
    case 'play': startLevel(levelN); break;
    case 'prev': levelN = Math.max(1, levelN - 1); showMenu(); break;
    case 'next': levelN = Math.min(w.level, levelN + 1); showMenu(); break;
    case 'menu': showMenu(); break;
    case 'upgrades': mode = 'menu'; hud.hidden = true; showUpgrades(); break;
    case 'themes': showThemes(); break;
    case 'settings': resetArmed = false; showSettings(); break;
    case 'pause': if (mode === 'play') showPause(); break;
    case 'resume':
      screen.hidden = true;
      mode = 'play';
      audio.setMusic(sim?.boss?.aggro ? 'boss' : 'play');
      break;
    case 'retry': startLevel(sim && !demo ? sim.def.n : levelN); break;
    case 'next-level': startLevel(Math.min(w.level, (sim?.def.n ?? levelN) + 1)); break;
    case 'buy': {
      const d = UPGRADES.find((u) => u.id === target?.dataset.id);
      if (!d) break;
      const lvl = save.up[d.id];
      const cost = upgradeCost(d, lvl);
      if (lvl < d.max && save.coins >= cost) {
        save.coins -= cost;
        save.up[d.id] = lvl + 1;
        persist();
        audio.coin();
        demo = false; // force the menu demo to restart with the new stats
      }
      showUpgrades();
      break;
    }
    case 'theme':
      if (target?.dataset.id) {
        save.theme = target.dataset.id;
        persist();
        applyTheme();
        showThemes();
      }
      break;
    case 'sfx':
    case 'music':
      save[name] = !save[name];
      persist();
      audio.setEnabled(save.sfx, save.music);
      showSettings();
      break;
    case 'seed-rand':
      el<HTMLInputElement>('seed-in').value = randomSeed();
      break;
    case 'seed-set': {
      const v = el<HTMLInputElement>('seed-in').value.trim().toUpperCase().replace(/[^A-Z0-9ÇĞİÖŞÜ_-]/g, '').slice(0, 24);
      if (!v) {
        el('msg').textContent = 'Önce bir tohum yaz ya da Rastgele’ye bas.';
        break;
      }
      save.seed = v;
      levelN = world(save).level;
      persist();
      showSettings(`Dünya değişti: ${v}`);
      break;
    }
    case 'export': {
      const code = exportCode(save);
      const box = el<HTMLTextAreaElement>('code-in');
      box.value = code;
      box.select();
      const done = (): void => { el('msg').textContent = 'Kod kopyalandı. Diğer cihazda yapıştır.'; };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, () => { el('msg').textContent = 'Kod kutuda; elle kopyala.'; });
      else el('msg').textContent = 'Kod kutuda; elle kopyala.';
      break;
    }
    case 'import': {
      const s = importCode(el<HTMLTextAreaElement>('code-in').value);
      if (!s) {
        el('msg').textContent = 'Kod geçersiz ya da eksik.';
        break;
      }
      save = s;
      persist();
      applyTheme();
      audio.setEnabled(save.sfx, save.music);
      levelN = world(save).level;
      showSettings('İlerleme yüklendi.');
      break;
    }
    case 'qr':
      void import('qrcode-generator').then((m) => {
        const qr = m.default(0, 'M');
        qr.addData(location.href.split('#')[0]);
        qr.make();
        el('qr').innerHTML = `<img class="qr" alt="QR kod" src="${qr.createDataURL(6, 0)}" /><p style="text-align:center">${esc(location.href.split('#')[0])}</p>`;
      });
      break;
    case 'reset':
      if (!resetArmed) {
        resetArmed = true;
        if (target) target.textContent = 'Emin misin? Tekrar bas';
        break;
      }
      resetArmed = false;
      save = freshSave();
      persist();
      applyTheme();
      levelN = 1;
      showSettings('İlerleme silindi.');
      break;
  }
}

stage.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!t) return;
  audio.unlock();
  audio.click();
  act(t.dataset.act!, t);
});

applyTheme();
showMenu();
requestAnimationFrame(frame);

// Handy for debugging from the console and for automated checks.
(window as unknown as Record<string, unknown>).__game = {
  get sim() { return sim; },
  get mode() { return mode; },
  get save() { return save; },
  start: startLevel,
  aim: (x: number) => { aim = x; },
  auto: (v: boolean) => { autoPlay = v; },
  theme: (id: string) => { save.theme = id; applyTheme(); },
  speed: (k: number) => { timeScale = k; },
};
