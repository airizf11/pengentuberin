import type { Plugin } from '../core/types';

/** The lower face (lip, chin, jaw line) drops with the mouth, like a real jaw. */
export const jaw: Plugin = {
  id: 'jaw',
  name: 'Jaw',
  description: 'Chin and jaw line move down as the mouth opens.',
  order: 60,
  defaultEnabled: true,
  settings: [{ key: 'strength', label: 'Jaw drop', type: 'range', min: 0, max: 1.5, step: 0.05, default: 1 }],
  create: ({ character }) => ({
    tick(f, s) {
      if (!f.mouth.enabled) return;
      f.jaw = f.mouth.open * character.def.jaw.maxDrop * (s.strength as number);
    },
  }),
};
