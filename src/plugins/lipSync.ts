import type { Plugin } from '../core/types';

/** Opens the mouth with the voice; the shape varies like syllables ("a" wide ↔ "o" round). */
export const lipSync: Plugin = {
  id: 'lip-sync',
  name: 'Lip sync',
  description: 'Mouth opens with your voice. Off = the original mouth from the art.',
  order: 30,
  defaultEnabled: true,
  settings: [{ key: 'size', label: 'Mouth opening', type: 'range', min: 0.4, max: 1.4, step: 0.05, default: 1 }],
  create: ({ rand }) => {
    let shape = 0;
    let shapeTarget = 0;
    let next = 0;
    return {
      tick(f, s) {
        const lv = f.voice.level;
        const talking = lv > 0.04;
        if (talking && f.t > next) {
          shapeTarget = rand();
          next = f.t + 70 + rand() * 70;
        }
        if (!talking) shapeTarget = 0;
        shape += (shapeTarget - shape) * 0.3;
        f.mouth.enabled = true;
        f.mouth.shape = shape;
        f.mouth.open = Math.min(1, lv * (0.75 + 0.35 * shape) * (s.size as number));
      },
    };
  },
};
