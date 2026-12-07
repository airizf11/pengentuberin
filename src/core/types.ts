export type Vec2 = [number, number];

export const LAYERS = ['body', 'back_hair', 'face', 'bangs'] as const;
export type LayerName = (typeof LAYERS)[number];
export type HairLayer = 'back_hair' | 'bangs';

// ---------- character definition (public/character/character.json) ----------
export interface EyeDef {
  /** Outline of the eye incl. lashes, used to cover it when blinking. */
  poly: Vec2[];
  top: number;
  bottom: number;
  /** Closed-eye lash curve: start, control point, end. */
  closed: [Vec2, Vec2, Vec2];
}

export interface CharacterDef {
  name: string;
  size: number;
  /** Head rotates around this point. */
  neckPivot: Vec2;
  /** Back hair gets looser the farther it is from here. */
  headCenter: Vec2;
  /** Extra room at the bottom so motion never reveals the cut-off edge. */
  bottomSlack: number;
  skinSample: Vec2;
  mouth: { cx: number; cy: number; angleDeg: number; half: number; patchRx: number; patchRy: number };
  jaw: { maxDrop: number; centerX: number; falloff: Vec2 };
  eyes: EyeDef[];
}

export interface StrandDef {
  tip: Vec2;
  root: Vec2;
  len: number;
}

export interface Character {
  def: CharacterDef;
  layers: Record<LayerName, HTMLImageElement>;
  tips: Record<HairLayer, StrandDef[]>;
}

// ---------- per-tick animation frame ----------
export type VoiceTier = 0 | 1 | 2 | 3; // silent, talking, loud, shouting

export interface VoiceInput {
  /** 0..1 mouth target from the mic (already gated/scaled). */
  target: number;
  tier: VoiceTier;
}

/**
 * Everything the renderer needs for one tick. The rig resets it to neutral every tick
 * and plugins (in order) write their contribution into it.
 */
export interface Frame {
  t: number;
  voice: { target: number; level: number; tier: VoiceTier };
  pose: {
    angle: number; // head rotation (rad)
    x: number;
    y: number;
    scale: number; // head scale (1 = normal)
    bodyAngle: number;
    breathe: number;
    shakeX: number;
    shakeY: number;
  };
  mouth: { enabled: boolean; open: number; shape: number; widen: number };
  eyes: { lid: number; widen: number; squeeze: number };
  jaw: number; // px
  hair: {
    backDisp: Vec2;
    bangDisp: Vec2;
    wave: number;
    strands: Record<HairLayer, Vec2[]>;
    /** Multiplier other plugins can raise (e.g. shouting makes hair livelier). */
    energy: number;
    /** One-off outward push for the strands (e.g. when a shout starts). */
    burst: number;
  };
}

// ---------- plugins ----------
export type SettingValue = number | boolean;
export type SettingValues = Record<string, SettingValue>;

export type SettingDef =
  | { key: string; label: string; type: 'range'; min: number; max: number; step: number; default: number; hint?: string }
  | { key: string; label: string; type: 'toggle'; default: boolean; hint?: string };

export interface PluginContext {
  character: Character;
  /** Seeded random (deterministic, so recordings can be replayed). */
  rand: () => number;
}

export interface PluginInstance {
  /** Called at a fixed 60 ticks/s. Read and write `frame`. */
  tick(frame: Frame, settings: SettingValues): void;
  /** Called when the plugin is switched back on. */
  reset?(): void;
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  /** Lower runs first. */
  order: number;
  defaultEnabled: boolean;
  settings: SettingDef[];
  create(ctx: PluginContext): PluginInstance;
}
