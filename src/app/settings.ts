import { toDb } from '../core/math';
import type { Plugin, SettingValues } from '../core/types';

export type Background = 'transparent' | 'green' | 'blue' | 'dark';

export type AudioSource = 'browser' | 'obs';

export interface AppSettings {
  audio: {
    gateDb: number;
    sensitivity: number;
    loudDb: number;
    shoutDb: number;
    /** 'browser' = mic via the browser, 'obs' = levels from an OBS audio source over obs-websocket */
    source: AudioSource;
    deviceId: string;
    obsUrl: string;
    obsPassword: string;
    obsInput: string;
  };
  background: Background;
  /** Max frames per second drawn (60 / 30 / 24). Lower = less CPU/GPU. */
  fps: number;
  /** Internal render size, 1 = full (e.g. 1200px), 0.5 = half. Lower = much less GPU work. */
  quality: number;
  plugins: Record<string, { enabled: boolean; settings: SettingValues }>;
}

export const FPS_OPTIONS = [60, 30, 24];
export const QUALITY_OPTIONS = [1, 0.75, 0.5];

const KEY = 'pengentuberin:v1';
/** The chosen mic is saved on its own so it sticks even in ?obs mode (where other settings are session-only). */
const MIC_KEY = 'pengentuberin:mic';

export function saveMic(deviceId: string) {
  try {
    localStorage.setItem(MIC_KEY, deviceId);
  } catch {
    /* ignore */
  }
}
const LEGACY_KEY = 'pngtuber'; // settings from the old single-file prototype

export function defaultSettings(plugins: Plugin[]): AppSettings {
  return {
    audio: {
      gateDb: -28,
      sensitivity: 7,
      loudDb: -18,
      shoutDb: -8,
      source: 'browser',
      deviceId: '',
      obsUrl: 'ws://127.0.0.1:4455',
      obsPassword: '',
      obsInput: '',
    },
    background: 'dark',
    fps: 60,
    quality: 1,
    plugins: Object.fromEntries(
      plugins.map((p) => [p.id, { enabled: p.defaultEnabled, settings: Object.fromEntries(p.settings.map((s) => [s.key, s.default])) }]),
    ),
  };
}

function readJSON(key: string) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

type SavedSettings = { audio?: Partial<AppSettings['audio']>; background?: Background; fps?: number; quality?: number; plugins?: AppSettings['plugins'] };

function merge(base: AppSettings, saved: SavedSettings): AppSettings {
  const out = structuredClone(base);
  Object.assign(out.audio, saved.audio ?? {});
  if (saved.background) out.background = saved.background;
  if (FPS_OPTIONS.includes(saved.fps as number)) out.fps = saved.fps!;
  if (QUALITY_OPTIONS.includes(saved.quality as number)) out.quality = saved.quality!;
  for (const [id, p] of Object.entries(saved.plugins ?? {})) {
    if (!out.plugins[id]) continue; // plugin no longer exists
    if (typeof p.enabled === 'boolean') out.plugins[id].enabled = p.enabled;
    Object.assign(out.plugins[id].settings, p.settings ?? {});
  }
  return out;
}

function fromLegacy(old: Record<string, unknown>): SavedSettings {
  const n = (k: string) => (typeof old[k] === 'number' ? (old[k] as number) : undefined);
  const plugins: AppSettings['plugins'] = {};
  const set = (id: string, key: string, v?: number) => {
    if (v === undefined) return;
    plugins[id] ??= { enabled: true, settings: {} };
    plugins[id].settings[key] = v;
  };
  set('talk-nods', 'energy', n('bounce'));
  set('idle-motion', 'strength', n('head'));
  set('hair-physics', 'strength', n('hair'));
  if (old.blink === false) plugins['blink'] = { enabled: false, settings: {} };
  return {
    audio: {
      gateDb: n('gate') !== undefined ? Math.round(toDb(n('gate')!)) : -28,
      sensitivity: n('sens') ?? 7,
      loudDb: n('loudDb') ?? -18,
      shoutDb: n('shoutDb') ?? -8,
      deviceId: typeof old.mic === 'string' ? old.mic : '',
    },
    background: (old.bg as Background) ?? 'dark',
    plugins,
  };
}

/**
 * URL overrides (handy for OBS):
 *   ?bg=transparent  ?gate=-30  ?sens=8  ?loud=-14  ?shout=-8  ?fps=30  ?quality=0.5
 *   ?src=obs&obsInput=Mic/Aux&obsPass=…&obsUrl=ws://127.0.0.1:4455   → mic levels from OBS
 *   ?blink=0                      → turn a plugin off/on
 *   ?hair-physics.strength=1.5    → set a plugin setting
 */
function applyUrl(s: AppSettings, q: URLSearchParams): boolean {
  let any = false;
  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : undefined);
  const audio: [string, keyof AppSettings['audio']][] = [['gate', 'gateDb'], ['sens', 'sensitivity'], ['loud', 'loudDb'], ['shout', 'shoutDb']];
  for (const [param, key] of audio) {
    const v = num(param);
    if (v !== undefined && !Number.isNaN(v)) ((s.audio as Record<string, unknown>)[key] = v), (any = true);
  }
  const str: [string, 'obsUrl' | 'obsPassword' | 'obsInput'][] = [['obsUrl', 'obsUrl'], ['obsPass', 'obsPassword'], ['obsInput', 'obsInput']];
  for (const [param, key] of str) if (q.has(param)) (s.audio[key] = q.get(param) ?? ''), (any = true);
  const src = q.get('src');
  if (src === 'obs' || src === 'browser') (s.audio.source = src), (any = true);
  if (q.has('bg')) (s.background = q.get('bg') as Background), (any = true);
  const fps = num('fps');
  if (fps && fps >= 10 && fps <= 60) (s.fps = fps), (any = true);
  const quality = num('quality');
  if (quality && quality >= 0.25 && quality <= 1) (s.quality = quality), (any = true);
  for (const [k, v] of q) {
    const [id, key] = k.split('.');
    const p = s.plugins[id];
    if (!p) continue;
    any = true;
    if (!key) p.enabled = v !== '0' && v !== 'false';
    else if (key in p.settings) p.settings[key] = typeof p.settings[key] === 'boolean' ? v !== '0' && v !== 'false' : Number(v);
  }
  return any;
}

export function loadSettings(plugins: Plugin[], q: URLSearchParams) {
  const base = defaultSettings(plugins);
  const saved = readJSON(KEY);
  const legacy = saved ? null : readJSON(LEGACY_KEY);
  const s = saved ? merge(base, saved) : legacy ? merge(base, fromLegacy(legacy)) : base;
  const overridden = applyUrl(s, q) || q.has('obs');
  if (q.has('obs')) s.background = 'transparent';
  try {
    const mic = localStorage.getItem(MIC_KEY);
    if (mic !== null) s.audio.deviceId = mic;
  } catch {
    /* ignore */
  }
  // URL overrides are for this session only — don't write them back over the saved settings
  return { settings: s, persist: !overridden };
}

export function saveSettings(s: AppSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode etc. — settings just won't persist */
  }
}
