import type { Plugin } from '../core/types';

/** Slow head sway and breathing so the character never looks frozen. */
export const idleMotion: Plugin = {
  id: 'idle-motion',
  name: 'Idle motion',
  description: 'Gentle head sway and breathing, always on in the background.',
  order: 10,
  defaultEnabled: true,
  settings: [
    { key: 'strength', label: 'Head sway', type: 'range', min: 0, max: 2.5, step: 0.1, default: 1 },
    { key: 'breathing', label: 'Breathing', type: 'toggle', default: true },
  ],
  create: () => ({
    tick(f, s) {
      const H = s.strength as number;
      const t = f.t;
      f.pose.angle += H * (0.01 * Math.sin(t / 2100) + 0.005 * Math.sin(t / 1270 + 1));
      f.pose.x += H * 4 * Math.sin(t / 2600);
      f.pose.y += H * 2.5 * Math.sin(t / 1900 + 2);
      if (s.breathing) f.pose.breathe = Math.sin(t / 900) * 0.006;
      f.pose.bodyAngle = -f.pose.angle * 0.25;
    },
  }),
};
