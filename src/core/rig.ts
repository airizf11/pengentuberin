import { seededRandom } from './math';
import { Renderer } from './renderer';
import type { Character, Frame, Plugin, PluginInstance, SettingValues, VoiceInput } from './types';

const TICK_MS = 1000 / 60;

function neutralFrame(ch: Character, t: number, voice: Frame['voice']): Frame {
  return {
    t,
    voice,
    pose: { angle: 0, x: 0, y: 0, scale: 1, bodyAngle: 0, breathe: 0, shakeX: 0, shakeY: 0 },
    mouth: { enabled: false, open: 0, shape: 0, widen: 0 },
    eyes: { lid: 0, widen: 0, squeeze: 0 },
    jaw: 0,
    hair: {
      backDisp: [0, 0],
      bangDisp: [0, 0],
      wave: 0,
      strands: { back_hair: ch.tips.back_hair.map(() => [0, 0]), bangs: ch.tips.bangs.map(() => [0, 0]) },
      energy: 1,
      burst: 0,
    },
  };
}

export interface PluginState {
  enabled: boolean;
  settings: SettingValues;
}

/**
 * Runs the plugins at a fixed 60 ticks/s and renders the latest frame.
 * Deterministic for a given seed + input sequence, so a video renderer can replay it.
 */
export class Rig {
  readonly renderer: Renderer;
  private instances = new Map<string, PluginInstance>();
  private state = new Map<string, PluginState>();
  private plugins: Plugin[];
  private voice: VoiceInput = { target: 0, tier: 0 };
  private level = 0;
  private lastT: number | null = null;
  private acc = 0;
  frame: Frame;

  constructor(readonly character: Character, plugins: Plugin[], opts: { seed?: number; useGL?: boolean; renderScale?: number } = {}) {
    this.plugins = [...plugins].sort((a, b) => a.order - b.order);
    const rand = seededRandom(opts.seed ?? 7);
    for (const p of this.plugins) {
      this.instances.set(p.id, p.create({ character, rand }));
      this.state.set(p.id, {
        enabled: p.defaultEnabled,
        settings: Object.fromEntries(p.settings.map((s) => [s.key, s.default])),
      });
    }
    this.renderer = new Renderer(character, opts.useGL ?? true, opts.renderScale ?? 1);
    this.frame = neutralFrame(character, 0, { target: 0, level: 0, tier: 0 });
  }

  setPlugin(id: string, patch: { enabled?: boolean; settings?: SettingValues }) {
    const s = this.state.get(id);
    if (!s) return;
    if (patch.enabled !== undefined && patch.enabled !== s.enabled) {
      s.enabled = patch.enabled;
      if (s.enabled) this.instances.get(id)?.reset?.();
    }
    if (patch.settings) Object.assign(s.settings, patch.settings);
  }

  setVoice(v: VoiceInput) {
    this.voice = v;
  }

  /** Advance to time `t` (ms). Runs as many fixed ticks as needed. */
  step(t: number) {
    if (this.lastT === null) this.lastT = t;
    this.acc += Math.min(250, t - this.lastT);
    this.lastT = t;
    while (this.acc >= TICK_MS) {
      this.tick(t - this.acc + TICK_MS);
      this.acc -= TICK_MS;
    }
  }

  private tick(t: number) {
    // shared voice smoothing: fast attack, slower release
    const target = this.voice.target;
    this.level += (target - this.level) * (target > this.level ? 0.55 : 0.18);
    const f = neutralFrame(this.character, t, { target, level: this.level, tier: this.voice.tier });
    for (const p of this.plugins) {
      const s = this.state.get(p.id)!;
      if (s.enabled) this.instances.get(p.id)!.tick(f, s.settings);
    }
    this.frame = f;
  }

  render(ctx: CanvasRenderingContext2D) {
    this.renderer.render(ctx, this.frame);
  }
}
