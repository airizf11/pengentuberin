import { useCallback, useEffect, useRef, useState } from 'react';
import { MicInput, VoiceMeter } from '../core/audio';
import { loadCharacter } from '../core/character';
import { ObsAudioInput, type ObsAudioStatus } from '../core/obsAudio';
import { Rig } from '../core/rig';
import type { Character, SettingValue, VoiceTier } from '../core/types';
import { builtinPlugins } from '../plugins';
import { Panel, type MicState } from '../ui/Panel';
import { loadSettings, saveMic, saveSettings, type AppSettings, type Background } from './settings';

const Q = new URLSearchParams(location.search);
const PLUGINS = builtinPlugins;
const BG: Record<Background, string> = { transparent: 'transparent', green: '#00ff00', blue: '#0000ff', dark: '#1b1b1f' };

// debug params: ?test (fake voice) ?nogl ?open=0..1 ?lid=0..1 ?tier=0..3
const num = (k: string) => (Q.has(k) ? Number(Q.get(k)) : null);
const DEBUG = { test: Q.has('test'), open: num('open'), lid: num('lid'), tier: num('tier') as VoiceTier | null };

export function App() {
  const [{ persist, settings: initial }] = useState(() => loadSettings(PLUGINS, Q));
  const [settings, setSettings] = useState<AppSettings>(initial);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [character, setCharacter] = useState<Character | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(!Q.has('obs'));
  const [webgl, setWebgl] = useState(true);
  const [mic, setMic] = useState<MicState>({ devices: [], status: 'off' });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const quality = settings.quality;
  const rigRef = useRef<Rig | null>(null);
  const micRef = useRef(new MicInput());
  const obsRef = useRef(new ObsAudioInput());
  const [obsStatus, setObsStatus] = useState<ObsAudioStatus>(obsRef.current.status);
  const meterRef = useRef(new VoiceMeter());
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  mutedRef.current = muted;
  const [pointerActive, setPointerActive] = useState(false);

  useEffect(() => {
    loadCharacter('./character').then(setCharacter, (e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (persist) saveSettings(settings);
  }, [settings, persist]);

  useEffect(() => {
    document.body.style.background = BG[settings.background];
  }, [settings.background]);

  // rig + render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!character || !canvas) return;
    const rig = new Rig(character, PLUGINS, { useGL: !Q.has('nogl'), renderScale: quality });
    rigRef.current = rig;
    setWebgl(rig.renderer.webgl);
    for (const [id, st] of Object.entries(settingsRef.current.plugins)) rig.setPlugin(id, st);
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let lastDraw = -Infinity;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // FPS cap: skip drawing until the next frame is due (small tolerance for timer jitter)
      if (t - lastDraw < 1000 / settingsRef.current.fps - 2) return;
      lastDraw = t;
      const src = settingsRef.current.audio.source === 'obs' ? obsRef.current : micRef.current;
      const rms = DEBUG.test ? Math.max(0, Math.sin(t / 180)) * 0.25 : src.rms();
      const voice = meterRef.current.update(t, rms, settingsRef.current.audio, mutedRef.current);
      if (DEBUG.tier !== null) voice.tier = DEBUG.tier;
      rig.setVoice(voice);
      rig.step(t);
      if (DEBUG.open !== null) Object.assign(rig.frame.mouth, { enabled: true, open: DEBUG.open });
      if (DEBUG.lid !== null) rig.frame.eyes.lid = DEBUG.lid;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      rig.render(ctx);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      rigRef.current = null;
    };
  }, [character, quality]);

  // push plugin settings into the rig
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    for (const [id, st] of Object.entries(settings.plugins)) rig.setPlugin(id, st);
  }, [settings.plugins, character]);

  const startMic = useCallback(async (deviceId = settingsRef.current.audio.deviceId) => {
    try {
      await micRef.current.start(deviceId || undefined);
      setMic({ devices: await MicInput.devices(), status: 'running' });
    } catch (e) {
      setMic((m) => ({ ...m, status: 'error', error: (e as Error).name }));
    }
  }, []);

  // browser mic: starts automatically in ?obs mode
  useEffect(() => {
    if (Q.has('obs') && settingsRef.current.audio.source === 'browser') void startMic();
    return () => micRef.current.stop();
  }, [startMic]);

  // OBS audio: connect to obs-websocket whenever that source is selected
  const { source, obsUrl, obsPassword, obsInput } = settings.audio;
  useEffect(() => {
    const obs = obsRef.current;
    obs.onStatus = setObsStatus;
    if (source !== 'obs') return void obs.disconnect();
    micRef.current.stop();
    setMic((m) => ({ ...m, status: 'off' }));
    const id = setTimeout(() => void obs.connect({ url: obsUrl, password: obsPassword, input: obsInput }), 300); // debounce typing
    return () => {
      clearTimeout(id);
      obs.disconnect();
    };
  }, [source, obsUrl, obsPassword, obsInput]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      if (k === 'h') setPanelOpen((v) => !v);
      if (k === 'm') setMuted((v) => !v);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // the "show panel" button only appears while the mouse moves, so it never sits on stream
  useEffect(() => {
    let timer = 0;
    const onMove = () => {
      setPointerActive(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setPointerActive(false), 2000);
    };
    addEventListener('pointermove', onMove);
    return () => {
      removeEventListener('pointermove', onMove);
      clearTimeout(timer);
    };
  }, []);

  const onAudio = (patch: Partial<AppSettings['audio']>) => {
    setSettings((s) => ({ ...s, audio: { ...s.audio, ...patch } }));
    if (patch.deviceId !== undefined) {
      saveMic(patch.deviceId);
      if (micRef.current.running) void startMic(patch.deviceId);
    }
  };

  const onPlugin = (id: string, patch: { enabled?: boolean; settings?: Record<string, SettingValue> }) =>
    setSettings((s) => {
      const cur = s.plugins[id];
      return {
        ...s,
        plugins: { ...s.plugins, [id]: { enabled: patch.enabled ?? cur.enabled, settings: { ...cur.settings, ...patch.settings } } },
      };
    });

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-white">
        <div className="max-w-md space-y-2 rounded-xl bg-zinc-900 p-6">
          <h1 className="font-bold">No character loaded</h1>
          <p className="text-sm text-white/70">{error}</p>
          <p className="text-sm text-white/50">
            Put your character in <code>public/character/</code> — see <code>docs/character.md</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {character && (
        <canvas
          ref={canvasRef}
          width={Math.round(character.def.size * quality)}
          height={Math.round(character.def.size * quality)}
          className="absolute inset-0 h-full w-full object-contain"
        />
      )}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className={`fixed top-3 left-3 z-10 rounded-lg bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/10 transition-opacity duration-300 hover:bg-zinc-800 ${
            pointerActive ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          Show panel <kbd className="opacity-50">H</kbd>
        </button>
      )}
      {panelOpen && (
        <Panel
          muted={muted}
          onToggleMute={() => setMuted((v) => !v)}
          onHide={() => setPanelOpen(false)}
          settings={settings}
          plugins={PLUGINS}
          mic={mic}
          obs={obsStatus}
          webgl={webgl}
          onStartMic={() => void startMic()}
          onAudio={onAudio}
          onBackground={(bg) => setSettings((s) => ({ ...s, background: bg }))}
          onDisplay={(patch) => setSettings((s) => ({ ...s, ...patch }))}
          onPlugin={onPlugin}
          readMeter={() => meterRef.current.reading}
          onResetMeter={() => meterRef.current.resetStats()}
        />
      )}
    </>
  );
}
