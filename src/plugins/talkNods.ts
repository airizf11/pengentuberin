import type { Spring } from '../core/math';
import type { Plugin } from '../core/types';

/** Small head nods on stressed syllables and a slight lean-in while talking. */
export const talkNods: Plugin = {
  id: 'talk-nods',
  name: 'Talk nods',
  description: 'Nods on stressed syllables and leans in a little while speaking, like people do.',
  order: 20,
  defaultEnabled: true,
  settings: [{ key: 'energy', label: 'Energy', type: 'range', min: 0, max: 2, step: 0.1, default: 1 }],
  create: ({ rand }) => {
    let prev = 0;
    let next = 0;
    let lean = 0;
    const nod: Spring = [0, 0];
    const tilt: Spring = [0, 0];
    return {
      reset() {
        nod[0] = nod[1] = tilt[0] = tilt[1] = lean = 0;
      },
      tick(f, s) {
        const E = s.energy as number;
        const lv = f.voice.level;
        // a sharp rise in volume = a stressed syllable
        if (lv - prev > 0.06 && lv > 0.15 && f.t > next) {
          nod[1] += (1.6 + rand() * 1.2) * E;
          tilt[1] += (rand() - 0.5) * 0.004 * E;
          next = f.t + 220 + rand() * 200;
        }
        prev = lv;
        for (const sp of [nod, tilt]) {
          sp[1] += -sp[0] * 0.12;
          sp[1] *= 0.8;
          sp[0] += sp[1];
        }
        lean += ((lv > 0.04 ? 1 : 0) - lean) * 0.03;
        f.pose.y += nod[0] + lean * 2 * E;
        f.pose.angle += tilt[0];
      },
    };
  },
};
