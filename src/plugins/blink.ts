import type { Plugin } from '../core/types';

/** Natural random blinking, with the occasional double blink. */
export const blink: Plugin = {
  id: 'blink',
  name: 'Blink',
  description: 'Random blinks every few seconds; the lid slides down instead of popping.',
  order: 50,
  defaultEnabled: true,
  settings: [
    { key: 'rate', label: 'Blink rate', type: 'range', min: 0.3, max: 2, step: 0.1, default: 1 },
    { key: 'double', label: 'Double blinks', type: 'toggle', default: true },
  ],
  create: ({ rand }) => {
    let start = -1e9;
    let next = 1500;
    return {
      tick(f, s) {
        if (f.t > next) {
          start = f.t;
          const gap = (2500 + rand() * 3500) / (s.rate as number);
          next = f.t + (s.double && rand() < 0.15 ? 260 : gap);
        }
        if (f.eyes.squeeze > 0.5) return; // "><" eyes win
        const bt = f.t - start; // close 70ms, hold 50ms, open 100ms
        f.eyes.lid = bt < 70 ? bt / 70 : bt < 120 ? 1 : bt < 220 ? 1 - (bt - 120) / 100 : 0;
      },
    };
  },
};
