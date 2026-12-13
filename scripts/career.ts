// Plays a whole career level by level with the threat rules, the way the game applies them.
import { buildLevel } from '../src/gen/tune';
import { botSteer } from '../src/sim/bot';
import { Sim } from '../src/sim/sim';
import { isClean, levelScore, nextThreat, threatMul, threatReward, upgradeMul } from '../src/core/threat';
import { BASE_SOLDIERS, type GameMode } from '../src/sim/types';
const seed = process.argv[2] ?? 'ALFA-1234';
const to = Number(process.argv[3] ?? 30);
interface P { name: string; sol: number; dmg: number; rate: number; guard: number; skill: number }
const players: P[] = ([
  { name: 'zayıf oyuncu (ateş gücünün %85’i), yükseltmesiz', sol: 0, dmg: 1, rate: 1, guard: 0, skill: 0.85 },
  { name: 'iyi oyuncu, yükseltmesiz', sol: 0, dmg: 1, rate: 1, guard: 0, skill: 1 },
  { name: 'iyi oyuncu, orta yükseltme (+3 asker, hasar +%20, hız +%15), muhafız 2', sol: 3, dmg: 1.2, rate: 1.15, guard: 2, skill: 1 },
  { name: 'iyi oyuncu, tam yükseltme (+5 asker, hasar +%40, hız +%30), muhafız 3', sol: 5, dmg: 1.4, rate: 1.3, guard: 3, skill: 1 },
] as P[]).filter((_, i) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(i)));
for (const mode of (process.argv[4] ? [process.argv[4]] : ['attack', 'defense']) as GameMode[]) {
  console.log(`\n=== ${seed} · ${mode} · bölüm 1–${to} ===`);
  for (const p of players) {
    let st = { threat: 0 };
    let clean = 0, costly = 0, defeats = 0, score = 0, coinsMul = 0, lossPct = 0, wins = 0;
    const line: string[] = [];
    const tline: string[] = [];
    for (let n = 1; n <= to; n++) {
      const def = buildLevel(seed, n, mode);
      for (let attempt = 0; attempt < 8; attempt++) {
        const hpMul = threatMul(st.threat) * upgradeMul(p.dmg, p.rate);
        const sim = new Sim(def, { startSoldiers: BASE_SOLDIERS + p.sol, dmgMul: p.dmg * p.skill, rateMul: p.rate, guard: p.guard, hpMul, headless: true });
        while (sim.status === 'run' && sim.t < 400) {
          botSteer(sim, 'good');
          const cg = sim.crates.find((x) => x.reward.t === 'guard');
          // Go for the cage only while nothing dangerous is close.
          let near = 1e9;
          for (const e of sim.enemies) if (e.aggro && e.z - sim.z < near) near = e.z - sim.z;
          if (process.env.HUNT !== '0' && !sim.gates.some((g) => !g.done && g.z - sim.z < Math.max(sim.speed, 1) * 2.3) && cg && cg.z - sim.z > 1.5 && cg.z - sim.z < (mode === 'defense' ? 24 : 99) && near > (mode === 'defense' ? 16 : 12)) sim.targetX = cg.x;
          if (process.env.MYST === '1') {
            // A gambler: always walks through the mystery pane.
            const gt = sim.gates.find((g) => !g.done && g.z - sim.z > 0 && g.z - sim.z < Math.max(sim.speed, 1) * 2.1 && g.panes.some((q) => q.hidden));
            if (gt) sim.targetX = gt.panes.find((q) => q.hidden)!.x;
          }
          if (sim.guardReady && (def.boss ? !!sim.boss?.aggro : sim.z > def.length * 0.45)) sim.callGuard();
          sim.step();
        }
        const run = { won: sim.status === 'won', lost: sim.lost, peak: sim.peak };
        const c = isClean(run);
        if (run.won) {
          wins++; lossPct += (run.lost / run.peak) * 100;
          if (c) clean++; else costly++;
          score += levelScore(n, def.par, sim.n, c, st.threat);
          coinsMul += threatReward(st.threat);
        } else defeats++;
        line.push(run.won ? (run.lost === 0 ? '●' : c ? '○' : '◐') : '✗');
        st = { threat: nextThreat(st.threat, run) };
        if (run.won) break;
      }
      tline.push(String(st.threat));
      line.push(' ');
    }
    console.log(`\n${p.name}`);
    console.log('  ' + line.join(''));
    console.log('  tehdit: ' + tline.join(' '));
    console.log(`  kayıpsız/temiz ${clean} · bedelli galibiyet ${costly} · yenilgi ${defeats} · galibiyette ort. kayıp %${(lossPct / Math.max(1, wins)).toFixed(0)} · skor ${score} · ort. altın çarpanı ×${(coinsMul / Math.max(1, wins)).toFixed(2)} · son tehdit ${st.threat}`);
  }
}
console.log('\n● kayıpsız  ○ temiz (≤%8 kayıp)  ◐ bedelli galibiyet  ✗ yenilgi');
