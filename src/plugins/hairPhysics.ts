import { clampAbs, springTo, type Spring } from '../core/math';
import type { HairLayer, Plugin, StrandDef, Vec2 } from '../core/types';

interface Strand {
  def: StrandDef;
  dir: Vec2;
  k: number;
  c: number;
  f: number;
  ph: number;
  ph2: number;
  max: number;
  o: Vec2;
  v: Vec2;
}

/**
 * Hair that follows the head with lag, plus physics for every pointy strand:
 * settles with gravity at rest, flutters while talking, gets flung by head moves.
 */
export const hairPhysics: Plugin = {
  id: 'hair-physics',
  name: 'Hair physics',
  description: 'Hair lags behind the head; each pointy strand settles, flutters and swings on its own.',
  order: 90,
  defaultEnabled: true,
  settings: [
    { key: 'strength', label: 'Overall', type: 'range', min: 0, max: 2.5, step: 0.1, default: 1 },
    { key: 'gravity', label: 'Gravity (rest)', type: 'range', min: 0, max: 2, step: 0.1, default: 1 },
    { key: 'flutter', label: 'Flutter (talking)', type: 'range', min: 0, max: 2, step: 0.1, default: 1 },
  ],
  create: ({ character, rand }) => {
    const [px, py] = character.def.neckPivot;
    const mk = (list: StrandDef[]): Strand[] =>
      list.map((def) => {
        const dx = def.tip[0] - def.root[0];
        const dy = def.tip[1] - def.root[1];
        const len = Math.hypot(dx, dy) || 1;
        const soft = Math.min(1, len / 170); // longer strand = softer
        return {
          def,
          dir: [dx / len, dy / len],
          k: 0.09 - 0.04 * soft + rand() * 0.01,
          c: 0.1 + rand() * 0.03,
          f: 5 + rand() * 4,
          ph: rand() * 6.28,
          ph2: rand() * 6.28,
          max: 4 + 0.16 * len,
          o: [0, 0],
          v: [0, 0],
        };
      });
    const strands: Record<HairLayer, Strand[]> = {
      back_hair: mk(character.tips.back_hair),
      bangs: mk(character.tips.bangs),
    };
    // whole-mass lag springs
    const sp: Record<'ba' | 'bx' | 'by' | 'fa' | 'fx' | 'fy', Spring> = {
      ba: [0, 0], bx: [0, 0], by: [0, 0], fa: [0, 0], fx: [0, 0], fy: [0, 0],
    };
    let prev: { x: number; y: number; a: number } | null = null;
    let prevVel = { x: 0, y: 0, a: 0 };

    return {
      reset() {
        prev = null;
        for (const list of Object.values(strands)) for (const s of list) s.o = [0, 0];
      },
      tick(f, set) {
        const K = set.strength as number;
        const { angle, x, y } = f.pose;
        const lv = f.voice.level;
        const energy = f.hair.energy;

        springTo(sp.ba, angle, 0.06, 0.86);
        springTo(sp.bx, x, 0.07, 0.86);
        springTo(sp.by, y, 0.07, 0.86);
        springTo(sp.fa, angle, 0.1, 0.82);
        springTo(sp.fx, x, 0.11, 0.82);
        springTo(sp.fy, y, 0.11, 0.82);
        f.hair.backDisp = [clampAbs(((sp.ba[0] - angle) * 420 + (sp.bx[0] - x) * 2) * K, 24), clampAbs((sp.by[0] - y) * 1.6 * K, 16)];
        f.hair.bangDisp = [clampAbs(((sp.fa[0] - angle) * 300 + (sp.fx[0] - x) * 1.4) * K, 12), clampAbs((sp.fy[0] - y) * K, 8)];
        f.hair.wave = K * (0.4 + 1.0 * lv) * energy;

        // head acceleration drives strand inertia
        const vel = prev ? { x: x - prev.x, y: y - prev.y, a: angle - prev.a } : { x: 0, y: 0, a: 0 };
        const acc = { x: vel.x - prevVel.x, y: vel.y - prevVel.y, a: vel.a - prevVel.a };
        prev = { x, y, a: angle };
        prevVel = vel;

        const ts = f.t / 1000;
        for (const layer of ['back_hair', 'bangs'] as const) {
          const amt = layer === 'bangs' ? 0.6 : 1;
          strands[layer].forEach((s, i) => {
            const [dx, dy] = s.dir;
            const perp: Vec2 = [-dy, dx];
            // gravity: sideways strands droop most; talking lifts them a little
            const sag = K * amt * (set.gravity as number) * (2.5 + 2.5 * (1 - Math.abs(dy))) * (1 - 0.35 * lv);
            // inertia: the tip is left behind when the head accelerates
            const rx = s.def.tip[0] - px;
            const ry = s.def.tip[1] - py;
            const ax = acc.x - acc.a * ry;
            const ay = acc.y + acc.a * rx;
            // flutter while talking + tiny idle drift
            const wv = Math.sin(ts * s.f + s.ph) + 0.5 * Math.sin(ts * s.f * 2.3 + s.ph2);
            const fl = K * amt * ((set.flutter as number) * 0.55 * lv * energy * wv + 0.03 * Math.sin(ts * s.f * 0.25 + s.ph));
            for (let j = 0; j < 2; j++) {
              s.v[j] += ((j === 1 ? sag : 0) - s.o[j]) * s.k;
              s.v[j] *= 1 - s.c;
              s.v[j] += perp[j] * fl - (j ? ay : ax) * 1.8 * K * amt + s.dir[j] * f.hair.burst * 4 * K * amt;
              s.o[j] += s.v[j];
            }
            const m = Math.hypot(s.o[0], s.o[1]);
            const max = s.max * (1 + 0.4 * (energy - 1));
            if (m > max) {
              s.o[0] *= max / m;
              s.o[1] *= max / m;
            }
            f.hair.strands[layer][i] = [s.o[0], s.o[1]];
          });
        }
      },
    };
  },
};
