import type { Plugin } from '../core/types';

/**
 * Voice-driven expressions:
 *  loud  → eyes open wider, wider mouth, head leans in, livelier hair
 *  shout → "><" eyes, big wide mouth, head pushed forward, shake, hair burst
 * The voice tiers come from the mic meter (Loud / Shout thresholds in the Audio section).
 */
export const expressions: Plugin = {
  id: 'expressions',
  name: 'Voice expressions',
  description: 'Loud = wider eyes & mouth. Shouting = "><" eyes, head pushed forward, shake and hair burst.',
  order: 40,
  defaultEnabled: true,
  settings: [
    { key: 'loud', label: 'Loud intensity', type: 'range', min: 0, max: 1.5, step: 0.05, default: 1 },
    { key: 'shout', label: 'Shout intensity', type: 'range', min: 0, max: 1.5, step: 0.05, default: 1 },
    { key: 'shake', label: 'Shake when shouting', type: 'range', min: 0, max: 2, step: 0.1, default: 1 },
    { key: 'squeeze', label: '"><" eyes when shouting', type: 'toggle', default: true },
  ],
  create: ({ rand }) => {
    let loudW = 0;
    let shoutW = 0;
    let wasShouting = false;
    return {
      reset() {
        loudW = shoutW = 0;
        wasShouting = false;
      },
      tick(f, s) {
        const tier = f.voice.tier;
        // smooth blend in/out so expressions don't snap
        loudW += ((tier === 2 ? 1 : 0) - loudW) * 0.15;
        shoutW += ((tier === 3 ? 1 : 0) - shoutW) * 0.2;
        const L = loudW * (s.loud as number);
        const S = shoutW * (s.shout as number);

        // loud
        f.eyes.widen += L;
        f.mouth.widen += 0.5 * L;
        if (f.mouth.enabled) f.mouth.open = Math.max(f.mouth.open, 0.35 * loudW * Math.min(1, f.voice.level * 3));
        f.pose.scale += 0.012 * L;
        f.hair.energy *= 1 + 0.5 * L;

        // shout
        if (s.squeeze && shoutW > 0.5) f.eyes.squeeze = 1;
        else f.eyes.widen += 0.6 * S;
        f.mouth.widen += S;
        if (f.mouth.enabled) {
          f.mouth.open = Math.max(f.mouth.open, 0.75 * shoutW);
          f.mouth.shape *= 1 - shoutW; // wide "a" shape
        }
        f.pose.scale += 0.03 * S;
        f.pose.y -= 3 * S;
        const shake = 2.2 * (s.shake as number) * S;
        f.pose.shakeX += (rand() - 0.5) * 2 * shake;
        f.pose.shakeY += (rand() - 0.5) * 2 * shake;
        f.hair.energy *= 1 + 1.2 * S;

        const shouting = tier === 3;
        if (shouting && !wasShouting) f.hair.burst = s.shout as number;
        wasShouting = shouting;
      },
    };
  },
};
