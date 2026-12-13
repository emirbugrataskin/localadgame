import './ui/style.css';
import { registerSW } from 'virtual:pwa-register';
import { GameAudio } from './audio/audio';
import { randomSeed } from './core/rng';
import { UPGRADES, exportCode, freshSave, importCode, loadSave, storeSave, trackOf, upgradeCost, type Save } from './core/save';
import { isClean, levelScore, nextThreat, threatMul, threatReward, upgradeMul } from './core/threat';
import { getLevel } from './gen/cache';
import { UNLOCKS, isBossLevel, tierUnlockLevel } from './gen/level';
import { Fx } from './render/fx';
import { GATE_COLORS, Renderer, opCaption, opText, rewardText } from './render/renderer';
import { buildSprites } from './render/sprites';
import { botSteer } from './sim/bot';
import { Sim } from './sim/sim';
import { BASE_SOLDIERS, DT, ROAD_HALF, type GameMode, type LevelDef, type SimCfg, type SimEvent } from './sim/types';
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
let levelN = trackOf(save).level;
let aim = 0;
let keyDir = 0;
let endTimer = 0;
let cardTimer = 0;
let toastTimer = 0;
let hintOn = false;
let time = 0;
let autoPlay = false; // debug: let the bot steer a real level
let timeScale = 1; // debug: fast-forward

const MODE_NAME: Record<GameMode, string> = { attack: 'Saldırı', defense: 'Savunma' };
const MODE_DESC: Record<GameMode, string> = { attack: 'Koş, kapıyı seç, yolu aç', defense: 'Barikatı tut, dalgaları kır' };

const ICON = {
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.6 7.1L12 17.8 5.6 21.4l1.6-7.1L1.8 9.4 9 8.6z"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M16 3L7 12l9 9" fill="none" stroke="currentColor" stroke-width="4.5"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M8 3l9 9-9 9" fill="none" stroke="currentColor" stroke-width="4.5"/></svg>',
  medal: '<svg class="medal" viewBox="0 0 24 24"><path d="M6 1h5l2 7-4 2zM18 1h-5l-2 7 4 2z"/><circle class="disc" cx="12" cy="15" r="7.5"/><path class="em" d="M12 10.4l1.4 2.9 3.2.4-2.4 2.2.6 3.2-2.8-1.6-2.8 1.6.6-3.2-2.4-2.2 3.2-.4z"/></svg>',
};

/** One-time explanations, shown on the card before the level that needs them. */
interface Intro {
  key: string;
  n: number;
  mode?: GameMode;
  text: (t: Theme) => string;
}
const INTROS: Intro[] = [
  { key: 'def', n: 1, mode: 'defense', text: () => 'Savunma: birlik barikatta durur. Düşman dalga dalga gelir; kapılar ve sandıklar bantla sana doğru kayar.' },
  { key: 'sub', n: UNLOCKS.sub, text: () => 'Eksi kapılar ve sandıklar. Sandığı vurup kır, içindekini al.' },
  { key: 'runner', n: UNLOCKS.runner, text: (t) => `${t.enemyNames.runner}: hızlı gelir, erken vur.` },
  { key: 'mul', n: UNLOCKS.mul, text: () => 'Çarpan kapıları: ×2 mi, artı mı? Ordun büyüdükçe çarpan kazanır.' },
  {
    key: 'boss', n: 5,
    text: (t) => `${t.enemyNames.boss}: kırmızı şerit yanınca oradan çık, yoksa birliğin beşte biri gider. Her evrede korumaları gelir; onlar düşmeden kalkanı inmez.`,
  },
  { key: 'threat', n: 2, text: () => 'Tehdit: bölümü az kayıpla geçtikçe düşmanlar güçlenir, altın ve skor çarpanın büyür. Yenilirsen bir kademe düşer.' },
  { key: 'barrel', n: UNLOCKS.barrel, text: () => 'Patlayıcılar ve güç kapıları: atış hızı ve hasar.' },
  { key: 'mystery', n: UNLOCKS.mystery, text: () => 'Gizli kapı: “?” içinden ne çıkacağı ancak geçince belli olur. Çoğu zaman yandaki kapıdan iyisi çıkar; çıkmazsa asker kaybedersin.' },
  { key: 'brute', n: UNLOCKS.brute, text: (t) => `${t.enemyNames.brute}: yavaş ama dayanıklı. Ateşi üstüne topla.` },
  {
    key: 'guard', n: UNLOCKS.guard,
    text: (t) => `Kafesteki ${t.guardName}: kafesi kırarsan yanına geçer ve bir süre kalır. O varken hasarı önce o alır, ateş gücün artar.`,
  },
  { key: 'grow', n: UNLOCKS.grow, text: () => 'Büyüyen kapılar: kapıya ateş ettikçe değeri artar.' },
  { key: 'moving', n: UNLOCKS.moving, text: () => 'Kayan kapılar: ikisi birlikte kayar, doğru olanın altına gir.' },
  { key: 'bomber', n: UNLOCKS.bomber, text: (t) => `${t.enemyNames.bomber}: patlayınca yanındakilere de zarar verir.` },
];

function introFor(n: number, gm: GameMode): string {
  const parts: string[] = [];
  const mark = (key: string, text: string): void => {
    if (save.seen.includes(key)) return;
    save.seen.push(key);
    parts.push(text);
  };
  for (const i of INTROS) if (i.n === n && (!i.mode || i.mode === gm)) mark(i.key, i.text(theme));
  for (let t = 2; t <= theme.weapons.length; t++) {
    if (tierUnlockLevel(t) === n) mark(`w${t}`, `Yeni silah sandıklarda: ${theme.weapons[t - 1].name}.`);
  }
  if (save.up.guard > 0) mark('call', `${theme.guardName} hazır: sağ alttaki butonla (ya da boşluk tuşuyla) bölümde bir kez çağırabilirsin. Zamanını iyi seç.`);
  if (parts.length) persist();
  return parts.join(' ');
}

function simCfg(gm: GameMode = save.mode): SimCfg {
  const dmgMul = 1 + 0.04 * save.up.dmg;
  const rateMul = 1 + 0.03 * save.up.rate;
  return {
    startSoldiers: BASE_SOLDIERS + save.up.sol,
    dmgMul,
    rateMul,
    guard: save.up.guard,
    tierBonus: save.up.arsenal,
    // Enemies answer the threat level and half of what the upgrades add.
    hpMul: threatMul(trackOf(save, gm).threat) * upgradeMul(dmgMul, rateMul),
  };
}

const threatText = (t: number): string => (t < 0 ? `−${-t}` : String(t));
const mulText = (m: number): string => `×${m.toFixed(2)}`;
const numText = (v: number): string => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function applyTheme(): void {
  theme = themeById(save.theme);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  const s = root.style;
  s.setProperty('--accent', theme.ui.accent);
  s.setProperty('--accent2', theme.ui.accent2);
  s.setProperty('--ink', theme.ui.ink);
  s.setProperty('--display', theme.ui.display);
  s.setProperty('--num', theme.ui.num);
  s.setProperty('--text', theme.ui.text);
  // The canvas only uses a font once it has loaded; ask for both up front.
  void document.fonts?.load(`800 20px ${theme.ui.display}`, 'ĞİŞ 0123');
  void document.fonts?.load(`800 20px ${theme.ui.num}`, '0123');
  void document.fonts?.load(`600 16px ${theme.ui.text}`, 'ĞİŞ 0123');
  renderer.setTheme(theme);
  audio.setTheme(theme.audio);
}

function persist(): void {
  storeSave(save);
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const starsHtml = (n: number, cls = ''): string =>
  `<div class="stars ${cls}">${[1, 2, 3].map((i) => ICON.star.replace('<svg', i <= n ? '<svg class="on"' : '<svg')).join('')}</div>`;
const wallet = (): string => `<div class="row"><div class="pill cut n"><i class="coin"></i><span>${save.coins}</span></div>
  <div class="pill cut n">${ICON.medal}<span>${save.medals}</span></div></div>`;
const biomeName = (n: number, gm: GameMode): string => theme.biomes[(Math.floor((n - 1) / 10) + (gm === 'defense' ? 2 : 0)) % theme.biomes.length].name;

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
  sim = new Sim(getLevel(save.seed, Math.min(levelN, trackOf(save).level), save.mode), simCfg());
}

function showMenu(): void {
  mode = 'menu';
  hud.hidden = true;
  card.hidden = true;
  audio.setMusic('menu');
  const tr = trackOf(save);
  if (levelN > tr.level) levelN = tr.level;
  if (!demo || !sim || sim.def.n !== levelN || sim.def.seed !== save.seed || sim.def.mode !== save.mode) startDemo();
  const st = tr.stars[levelN - 1] ?? 0;
  const sub = [esc(biomeName(levelN, save.mode)), isBossLevel(levelN) ? '<em>Boss</em>' : '', levelN < tr.level ? 'tekrar' : ''].filter(Boolean).join(' · ');
  const total = tr.scores.reduce((a, b) => a + (b || 0), 0);
  const tabs = (['attack', 'defense'] as GameMode[]).map((m) => `<button class="mode cut ${m === save.mode ? 'on' : ''}" data-act="mode" data-id="${m}">
      <b class="d">${MODE_NAME[m]}</b><span>Bölüm ${trackOf(save, m).level}</span><span>${MODE_DESC[m]}</span></button>`).join('');
  show(`
    <div class="row spread">
      ${wallet()}
      <div class="world">Dünya<b>${esc(save.seed)}</b></div>
    </div>
    <h1 class="title d">Reklam<span>sız</span></h1>
    <div class="stamp d">Reklam yok · internet yok</div>
    <div class="deck">
      <div class="modes">${tabs}</div>
      <div class="level-pick cut">
        <div class="row">
          <button class="arrow cut" data-act="prev" ${levelN <= 1 ? 'disabled' : ''} aria-label="Önceki bölüm">${ICON.left}</button>
          <div class="grow">
            <div class="num d">Bölüm ${levelN}</div>
            <div class="sub">${sub}</div>
            ${starsHtml(st)}
            <div class="threat"><span class="${tr.threat >= 5 ? 'hot' : ''}">Tehdit <b>${threatText(tr.threat)}</b> · altın ${mulText(threatReward(tr.threat))}</span><span>Skor <b>${numText(total)}</b></span></div>
          </div>
          <button class="arrow cut" data-act="next" ${levelN >= tr.level ? 'disabled' : ''} aria-label="Sonraki bölüm">${ICON.right}</button>
        </div>
        <div class="gap"></div>
        <button class="btn primary cut" data-act="play">Oyna</button>
      </div>
      <div class="nav">
        <button class="btn small cut" data-act="upgrades">Yükselt</button>
        <button class="btn small cut" data-act="themes">Tema</button>
        <button class="btn small cut" data-act="settings">Ayarlar</button>
      </div>
    </div>`);
}

function header(title: string): string {
  return `<div class="row head"><button class="arrow cut" data-act="menu" aria-label="Geri">${ICON.left}</button><h2 class="grow d">${title}</h2>${wallet()}</div>`;
}

function showUpgrades(): void {
  const row = (d: (typeof UPGRADES)[number]): string => {
    const lvl = save.up[d.id];
    const maxed = lvl >= d.max;
    const cost = upgradeCost(d, lvl);
    const have = d.cur === 'medal' ? save.medals : save.coins;
    const name = d.id === 'guard' ? theme.guardName : d.name;
    const pips = Array.from({ length: d.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const price = `${d.cur === 'medal' ? ICON.medal : '<i class="coin"></i>'}${cost}`;
    return `<div class="panel cut up"><div class="row">
      <div class="grow"><div class="name d">${name}</div><div class="desc">${d.desc} · ${d.effect(lvl)}${maxed ? '' : ` → ${d.effect(lvl + 1)}`}</div>
      <div class="pips">${pips}</div></div>
      <button class="buy cut n" data-act="buy" data-id="${d.id}" ${maxed || have < cost ? 'disabled' : ''}>${maxed ? 'Tam' : price}</button>
    </div></div>`;
  };
  show(`${header('Yükselt')}
    <div class="group d">Altınla</div>${UPGRADES.filter((d) => d.cur === 'coin').map(row).join('')}
    <div class="group d">Madalyayla</div>${UPGRADES.filter((d) => d.cur === 'medal').map(row).join('')}
    <p class="foot">Madalya yalnızca boss'lardan gelir: ilk yenişte bir, üç yıldızla bir tane daha.<br />Yükseltmeler iki modda da geçerlidir. Düşmanlar hasar ve atış hızı yükseltmelerinin yarısı kadar güçlenir; bölümler yükseltmesiz de geçilecek şekilde ayarlanır.</p>`, true);
}

function showThemes(): void {
  const cards = THEMES.map((t) => `<button class="panel cut theme-card ${t.id === save.theme ? 'on' : ''}" data-act="theme" data-id="${t.id}">
      <canvas width="192" height="192" data-preview="${t.id}"></canvas>
      <div><b style="font-family:${esc(t.ui.display)}">${t.name}</b><span>${t.desc}</span></div></button>`).join('');
  show(`${header('Tema')}${cards}<p class="foot">Tema görünüşü, düşmanları ve sesi değiştirir; bölümler aynı kalır.</p>`, true);
  for (const c of Array.from(screen.querySelectorAll<HTMLCanvasElement>('canvas[data-preview]'))) {
    const t = themeById(c.dataset.preview!);
    const sp = buildSprites(t);
    const g = c.getContext('2d')!;
    const b = t.biomes[0];
    g.fillStyle = b.skyBot;
    g.fillRect(0, 0, 192, 192);
    g.fillStyle = b.ground;
    g.fillRect(0, 76, 192, 116);
    g.fillStyle = b.road;
    g.fillRect(20, 76, 152, 116);
    const put = (s: { img: HTMLCanvasElement; w: number; h: number; ax: number; ay: number }, x: number, y: number, k: number): void => {
      g.drawImage(s.img, x - s.ax * k, y - s.ay * k, s.w * k, s.h * k);
    };
    put(sp.enemy.brute[1], 138, 112, 26);
    put(sp.enemy.runner[1], 64, 110, 34);
    put(sp.enemy.grunt[1], 104, 128, 40);
    put(sp.unit[1][0], 60, 184, 52);
    put(sp.unit[1][2], 122, 186, 52);
  }
}

function showSettings(msg = ''): void {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  show(`${header('Ayarlar')}
    <div class="panel cut stack">
      <div class="row spread"><span class="label">Ses efektleri</span><button class="toggle ${save.sfx ? 'on' : ''}" data-act="sfx" aria-label="Ses efektleri"></button></div>
      <div class="row spread"><span class="label">Müzik</span><button class="toggle ${save.music ? 'on' : ''}" data-act="music" aria-label="Müzik"></button></div>
    </div>
    <div class="panel cut">
      <h3 class="d">Dünya tohumu</h3>
      <div class="seed">${esc(save.seed)}</div>
      <p>Bütün bölümler bu tohumdan üretilir. Aynı tohum her cihazda aynı bölümleri verir. Her tohumun ilerlemesi ayrı tutulur.</p>
      <div class="row"><input type="text" id="seed-in" maxlength="24" placeholder="Yeni tohum" autocomplete="off" autocapitalize="characters" spellcheck="false" />
      <button class="btn small cut" style="width:auto" data-act="seed-rand">Rastgele</button></div>
      <div class="gap"></div>
      <button class="btn small alt cut" data-act="seed-set">Tohumu değiştir</button>
    </div>
    <div class="panel cut">
      <h3 class="d">Cihazlar arası aktarım</h3>
      <p>Sunucu yok: ilerlemeni bir kod olarak kopyala, diğer cihazda yapıştır.</p>
      <button class="btn small cut" data-act="export">Kodu kopyala</button>
      <div class="gap"></div>
      <textarea id="code-in" placeholder="Kodu buraya yapıştır" spellcheck="false"></textarea>
      <div class="gap"></div>
      <button class="btn small alt cut" data-act="import">Koddan yükle</button>
      <p class="msg" id="msg">${esc(msg)}</p>
    </div>
    <div class="panel cut">
      <h3 class="d">Telefonda aç</h3>
      <p>${standalone ? 'Uygulama olarak çalışıyor.' : 'iPhone: bu adresi Safari’de aç, Paylaş → Ana Ekrana Ekle. Sonrasında internetsiz çalışır.'}</p>
      <button class="btn small cut" data-act="qr">QR kodu göster</button>
      <div id="qr"></div>
    </div>
    <div class="panel cut">
      <h3 class="d">Sıfırla</h3>
      <button class="btn small danger cut" data-act="reset">Bütün ilerlemeyi sil</button>
    </div>`, true);
}

function showPause(): void {
  mode = 'pause';
  audio.setMusic('off');
  show(`<div class="result"><h1 class="d">Duraklatıldı</h1><div class="gap"></div><div class="gap"></div>
    <div class="stack"><button class="btn primary cut" data-act="resume">Devam</button>
    <button class="btn cut" data-act="retry">Baştan başla</button>
    <button class="btn cut" data-act="menu">Menü</button></div></div>`);
}

interface Outcome {
  won: boolean;
  coins: number;
  medals: number;
  stars: number;
  first: boolean;
  score: number;
  record: boolean;
  /** Threat the level was played at, and what it is now. */
  threat: number;
  threatNow: number;
}

function showResult(o: Outcome): void {
  mode = 'result';
  hud.hidden = true;
  audio.setMusic('menu');
  const s = sim!;
  const def = s.def;
  const pct = Math.min(100, Math.round((s.z / def.length) * 100));
  const where = def.mode === 'defense' ? `dalga ${Math.max(1, s.wave)}/${def.waves.length}` : `yolun %${pct} kadarı`;
  const lostTitle = def.mode === 'defense' ? 'Barikat düştü' : 'Birlik düştü';
  const threatNote = o.threatNow > o.threat ? (s.lost === 0 ? 'kayıpsız: +2' : 'temiz geçiş: +1')
    : o.threatNow < o.threat ? 'yenilgi: −1, ödül de düşer' : o.won ? 'kayıp fazla: değişmedi' : 'en düşük seviyede';
  show(`<div class="result">
    <h1 class="d ${o.won ? 'win' : 'lose'}">${o.won ? 'Bölüm geçildi' : lostTitle}</h1>
    ${o.won ? starsHtml(o.stars, 'big') : `<p class="tagline">${MODE_NAME[def.mode]} ${def.n} · ${where}</p>`}
    <div class="gap"></div>
    <div class="panel cut">
      ${o.won ? `<div class="stat"><span>Kalan ${theme.unitsName}</span><b>${s.n}</b></div>` : ''}
      <div class="stat"><span>Kaybedilen ${theme.unitsName}</span><b>${s.lost}</b></div>
      <div class="stat"><span>Yok edilen düşman</span><b>${s.kills}</b></div>
      ${o.won ? `<div class="stat"><span>Skor<small>tehdit ${threatText(o.threat)}</small></span><b>${o.record ? '<em>rekor</em>' : ''}${numText(o.score)}</b></div>` : ''}
      <div class="stat"><span>Kazanılan altın${o.won && !o.first ? ' (tekrar)' : ''}<small>${mulText(threatReward(o.threat))}</small></span><b>+${o.coins}</b></div>
      ${o.medals ? `<div class="stat gain"><span>Boss madalyası</span><b>+${o.medals}</b></div>` : ''}
      <div class="stat${o.threatNow > o.threat ? ' gain' : ''}"><span>Tehdit<small>${threatNote}</small></span><b>${o.threatNow === o.threat ? threatText(o.threat) : `${threatText(o.threat)} → ${threatText(o.threatNow)}`}</b></div>
    </div>
    <div class="stack">
      ${o.won ? '<button class="btn primary cut" data-act="next-level">Sonraki bölüm</button>' : '<button class="btn primary cut" data-act="retry">Tekrar dene</button>'}
      ${o.won ? '<button class="btn cut" data-act="retry">Tekrar oyna</button>' : ''}
      <button class="btn cut" data-act="upgrades">Yükselt</button>
      <button class="btn cut" data-act="menu">Menü</button>
    </div></div>`);
}

// ------------------------------------------------------------------- flow

function startLevel(n: number, gm: GameMode = save.mode): void {
  levelN = n;
  show('<div class="loading d">Bölüm hazırlanıyor…</div>');
  // Let the message paint before the tuner blocks the thread for a moment.
  window.setTimeout(() => {
    let def: LevelDef;
    try {
      def = getLevel(save.seed, n, gm);
    } catch (err) {
      console.error(err);
      showMenu();
      return;
    }
    demo = false;
    fx.clear();
    sim = new Sim(def, simCfg(gm));
    aim = 0;
    screen.hidden = true;
    hud.hidden = false;
    el('hud-level').textContent = `${MODE_NAME[gm]} ${n}`;
    el('hud-wave').textContent = '';
    el('hud-boss').hidden = true;
    el('hud-boss').classList.remove('shielded');
    el('hud-boss-state').textContent = '';
    el('hud-toast').hidden = true;
    el('hud-alarm').hidden = true;
    el('hud-boss-name').textContent = theme.enemyNames.boss;
    el('hud-guard-name').textContent = theme.guardName;
    hintOn = n <= 2;
    el('hud-hint').hidden = !hintOn;
    const intro = introFor(n, gm);
    card.innerHTML = `<div class="kicker d">${MODE_NAME[gm]} · ${esc(biomeName(n, gm))}</div><h1 class="d">Bölüm ${n}</h1>
      ${def.boss ? '<div class="tag cut d">Boss</div>' : ''}
      ${intro ? `<div class="new cut"><b class="d">Yeni</b><span>${esc(intro)}</span></div><small>devam etmek için dokun</small>` : ''}`;
    card.hidden = false;
    cardTimer = intro ? 8 : 1.1;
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
  const tr = trackOf(save, def.mode);
  const won = s.status === 'won';
  const threat = tr.threat;
  const run = { won, lost: s.lost, peak: s.peak };
  const mul = (1 + 0.1 * save.up.coin) * threatReward(threat);
  const first = def.n >= tr.level;
  let score = 0;
  let record = false;
  let coins: number;
  let stars = 0;
  let medals = 0;
  if (won) {
    stars = s.n >= def.par * 0.8 ? 3 : s.n >= def.par * 0.4 ? 2 : 1;
    coins = Math.round((def.coinBase * (first ? 1 : 0.5) + s.coins) * mul);
    const before = tr.stars[def.n - 1] ?? 0;
    if (def.boss) medals = (first ? 1 : 0) + (stars === 3 && before < 3 ? 1 : 0);
    tr.stars[def.n - 1] = Math.max(before, stars);
    for (let i = 0; i < def.n; i++) tr.stars[i] ??= 0;
    score = levelScore(def.n, def.par, s.n, isClean(run), threat);
    record = score > (tr.scores[def.n - 1] ?? 0);
    if (record) tr.scores[def.n - 1] = score;
    for (let i = 0; i < def.n; i++) tr.scores[i] ??= 0;
    if (first) tr.level = def.n + 1;
    // Prepare the next level while the result screen is up.
    window.setTimeout(() => getLevel(save.seed, def.n + 1, def.mode), 700);
  } else {
    const done = def.mode === 'defense' ? s.wave / Math.max(1, def.waves.length) : s.z / def.length;
    coins = Math.round(def.coinBase * 0.25 * Math.min(1, done) * mul);
  }
  tr.threat = nextThreat(threat, run);
  if (tr.threat > tr.best) tr.best = tr.threat;
  save.coins += coins;
  save.medals += medals;
  persist();
  showResult({ won, coins, medals, stars, first, score, record, threat, threatNow: tr.threat });
}

function toast(text: string): void {
  const t = el('hud-toast');
  t.textContent = text;
  t.hidden = false;
  // Restart the pop animation.
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  toastTimer = 2.6;
}

function handle(e: SimEvent): void {
  const s = sim!;
  const loud = !demo;
  switch (e.t) {
    case 'shot':
      if (loud) audio.shot(s.tier);
      break;
    case 'hit':
      if (Math.random() < 0.6) fx.sparks(e.x, e.z, e.shield ? '#8fd8ff' : '#ffffff', e.big ? 3 : 2, e.big ? 6 : 3);
      if (loud) {
        if (e.shield) audio.clang();
        else audio.hit();
      }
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
      const what = cap ? `${cap} ${opText(e.op)}` : opText(e.op);
      fx.text(s.x, s.z + 1, e.hidden ? `? ${what}` : what, col, cap ? 0.9 : 1.5, s.guards.length ? 6.2 : 3.6);
      if (e.hidden) {
        fx.ring(s.x, s.z, 3.5, GATE_COLORS.mystery);
        if (loud) toast(e.good ? `Gizli kapı tuttu · ${what}` : `Gizli kapı boş çıktı · ${what}`);
      }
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
      fx.chunks(e.x, e.z, e.reward?.t === 'guard' ? '#59606c' : theme.crate.c1, 10, 6);
      fx.puff(e.x, e.z, theme.crate.c3, 1.1);
      if (e.reward && e.reward.t !== 'guard') fx.text(e.x, e.z, rewardText(e.reward), '#ffffff', 1.05);
      if (loud) {
        audio.crate(!!e.reward);
        if (e.reward?.t === 'coins') audio.coin();
      }
      break;
    case 'guard':
      fx.text(e.x, e.z, `${theme.guardName}!`, '#7dff6b', 1.3, 3.2);
      fx.ring(s.x, s.z, 3, '#7dff6b');
      fx.screenFlash('#7dff6b', 0.25);
      if (loud) {
        const g = s.guards[s.guards.length - 1];
        toast(`${theme.guardName} ${e.src === 'cage' ? 'kurtuldu' : 'geldi'} · ${Math.round(g ? g.dur : 0)} sn kalacak`);
        audio.weapon();
      }
      break;
    case 'guardLeave':
      fx.puff(e.x, e.z, theme.guard.dark, 1.2);
      if (loud) {
        toast(`${theme.guardName} ayrıldı`);
        audio.grow();
      }
      break;
    case 'guardHit':
      fx.text(e.x, e.z + 0.6, `−${Math.round(e.v)}`, '#cfe8c8', 0.8, 3.4);
      fx.sparks(e.x, e.z + 0.6, theme.guard.accent, 4, 5);
      if (loud) audio.clang();
      break;
    case 'guardDown':
      fx.chunks(e.x, e.z, theme.guard.body, 12, 7);
      fx.puff(e.x, e.z, theme.guard.dark, 1.6);
      fx.shake = Math.max(fx.shake, 0.4);
      if (loud) {
        toast(`${theme.guardName} düştü`);
        audio.kill(true);
      }
      break;
    case 'boom':
      fx.boom(e.x, e.z, e.radius);
      if (loud) audio.boom();
      break;
    case 'weapon':
      if (loud) {
        toast(`Yeni silah · ${theme.weapons[e.tier - 1].name}`);
        audio.weapon();
      }
      fx.screenFlash('#b06bff', 0.25);
      break;
    case 'wave':
      if (loud) {
        el('hud-wave').textContent = `Dalga ${e.i}/${e.total}`;
        if (e.i === e.total && e.total > 1) toast('Son dalga!');
      }
      break;
    case 'warn':
      if (loud) {
        audio.alarm();
        // The alarm banner says it; make room for it.
        el('hud-toast').hidden = true;
      }
      break;
    case 'slam':
      for (let i = 0; i < 4; i++) fx.boom(e.x + (Math.random() * 2 - 1) * e.hw * 0.8, e.z - 1 + i * 2.6, 2.4);
      fx.shake = Math.max(fx.shake, e.hit ? 0.7 : 0.4);
      if (e.hit) fx.screenFlash('#ff3b30', 0.4);
      if (loud) audio.slam();
      break;
    case 'phase':
      if (loud) {
        toast(`${theme.enemyNames.boss} öfkelendi · ${e.p}. evre`);
        audio.bossIn();
      }
      fx.shake = Math.max(fx.shake, 0.5);
      break;
    case 'shield':
      if (loud) {
        el('hud-boss').classList.toggle('shielded', e.on);
        el('hud-boss-state').textContent = e.on ? 'Kalkan · korumaları indir' : '';
        if (!e.on) audio.grow();
      }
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
      for (let i = 0; i < 6; i++) fx.boom(e.x + (Math.random() * 4 - 2), e.z + (Math.random() * 3 - 1.5), 3);
      fx.shake = 0.9;
      if (loud) {
        el('hud-boss').hidden = true;
        audio.setMusic('play');
      }
      break;
  }
}

let lastHud = '';

function callGuard(): void {
  if (sim && !demo && mode === 'play') sim.callGuard();
}

function updateHud(): void {
  const s = sim!;
  el('hud-progress').style.width = `${Math.min(100, (s.z / s.def.length) * 100).toFixed(1)}%`;
  const buffs: string[] = [];
  if (s.rateBuff > 1.001) buffs.push(`hız ×${s.rateBuff.toFixed(2)}`);
  if (s.dmgBuff > 1.001) buffs.push(`hasar ×${s.dmgBuff.toFixed(2)}`);
  // The called guard: ready, counting down, or spent.
  const called = s.guardCalled ? s.guards.find((g) => g.src === 'call') : undefined;
  const gs = !s.cfg.guard ? 'none' : s.guardReady ? 'ready' : called ? `on${Math.ceil(called.left)}` : 'used';
  const key = `${s.tier}|${buffs.join(' ')}|${s.coins}|${s.hazards.length > 0}|${gs}`;
  if (called) el('hud-guard-bar').style.width = `${Math.max(0, (called.left / called.dur) * 100).toFixed(1)}%`;
  if (key !== lastHud) {
    lastHud = key;
    const gb = el('hud-guard');
    gb.hidden = gs === 'none';
    gb.className = `guard-btn cut ${gs === 'ready' ? '' : called ? 'active' : 'used'}`;
    el('hud-guard-state').textContent = gs === 'ready' ? 'çağır' : called ? `${Math.ceil(called.left)} sn` : 'kullanıldı';
    el('hud-weapon').textContent = theme.weapons[s.tier - 1].name;
    el('hud-buffs').textContent = buffs.join(' · ');
    el('hud-coins').textContent = String(save.coins + s.coins);
    el('hud-alarm').hidden = s.hazards.length === 0;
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
      el('hud-alarm').hidden = true;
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
    else if (mode === 'play') callGuard();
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
  const tr = trackOf(save);
  // A level in progress (or just finished) decides what "retry" and "next" mean.
  const cur = sim && !demo ? sim.def : null;
  switch (name) {
    case 'play': startLevel(levelN); break;
    case 'prev': levelN = Math.max(1, levelN - 1); showMenu(); break;
    case 'next': levelN = Math.min(tr.level, levelN + 1); showMenu(); break;
    case 'menu': showMenu(); break;
    case 'mode':
      if (target?.dataset.id === 'attack' || target?.dataset.id === 'defense') {
        save.mode = target.dataset.id;
        levelN = trackOf(save).level;
        persist();
        showMenu();
      }
      break;
    case 'upgrades': mode = 'menu'; hud.hidden = true; showUpgrades(); break;
    case 'themes': showThemes(); break;
    case 'settings': resetArmed = false; showSettings(); break;
    case 'pause': if (mode === 'play') showPause(); break;
    case 'guard': callGuard(); break;
    case 'resume':
      screen.hidden = true;
      mode = 'play';
      audio.setMusic(sim?.boss?.aggro ? 'boss' : 'play');
      break;
    case 'retry': startLevel(cur ? cur.n : levelN, cur ? cur.mode : save.mode); break;
    case 'next-level':
      if (cur) startLevel(Math.min(trackOf(save, cur.mode).level, cur.n + 1), cur.mode);
      else startLevel(levelN);
      break;
    case 'buy': {
      const d = UPGRADES.find((u) => u.id === target?.dataset.id);
      if (!d) break;
      const lvl = save.up[d.id];
      const cost = upgradeCost(d, lvl);
      const have = d.cur === 'medal' ? save.medals : save.coins;
      if (lvl < d.max && have >= cost) {
        if (d.cur === 'medal') save.medals -= cost;
        else save.coins -= cost;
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
      levelN = trackOf(save).level;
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
      levelN = trackOf(save).level;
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
  call: callGuard,
  theme: (id: string) => { save.theme = id; applyTheme(); },
  speed: (k: number) => { timeScale = k; },
  sprites: () => buildSprites(theme),
};
