import { generateLevel } from '../src/gen/level';
const def = generateLevel(process.argv[2] ?? 'ALFA-1234', Number(process.argv[3] ?? 1));
let lastWave = -99;
for (const s of def.spawns) {
  if (s.k === 'gate') console.log(`z=${s.z.toFixed(0)} GATE ` + s.panes.map((p) => `${p.op.t}${p.op.v}${p.grow ? `(grow→${p.grow.max} per ${p.grow.per.toFixed(1)})` : ''}${p.vx ? '~' : ''}`).join(' | '));
  else if (s.k === 'crate') console.log(`z=${s.z.toFixed(0)} CRATE hp=${s.hp.toFixed(0)} ${JSON.stringify(s.reward)}`);
  else if (s.k === 'barrel') console.log(`z=${s.z.toFixed(0)} BARREL`);
  else if (s.z - lastWave > 3) { const grp = def.spawns.filter((o) => o.k === 'enemy' && o.z >= s.z && o.z < s.z + 6); console.log(`z=${s.z.toFixed(0)} WAVE${s.rush ? '(rush)' : ''} x${grp.length} hp=${grp.reduce((a, o: any) => a + o.hp, 0).toFixed(0)} dmg=${grp.reduce((a, o: any) => a + o.dmg, 0)}`); lastWave = s.z; }
  else lastWave = s.z;
}
console.log('segs', JSON.stringify(def.segs), 'boss', JSON.stringify(def.boss), 'len', def.length.toFixed(0), 'parEst', def.par);
