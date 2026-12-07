import { useState } from 'react';
import type { MeterReading } from '../core/audio';
import type { ObsAudioStatus } from '../core/obsAudio';
import type { Plugin, SettingValue } from '../core/types';
import { FPS_OPTIONS, QUALITY_OPTIONS, type AppSettings, type Background } from '../app/settings';
import { Section, Slider, Toggle } from './controls';
import { MARK, VoiceMeterView } from './VoiceMeterView';

export interface MicState {
  devices: MediaDeviceInfo[];
  status: 'off' | 'running' | 'error';
  error?: string;
}

interface Props {
  settings: AppSettings;
  plugins: Plugin[];
  mic: MicState;
  obs: ObsAudioStatus;
  webgl: boolean;
  onStartMic: () => void;
  onAudio: (patch: Partial<AppSettings['audio']>) => void;
  onBackground: (bg: Background) => void;
  onDisplay: (patch: Partial<Pick<AppSettings, 'fps' | 'quality'>>) => void;
  onPlugin: (id: string, patch: { enabled?: boolean; settings?: Record<string, SettingValue> }) => void;
  readMeter: () => MeterReading;
  onResetMeter: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onHide: () => void;
}

const OBS_ORIGIN = 'http://localhost:8787';

/** OBS keeps its own storage, so the copied URL carries the current audio calibration. */
function obsUrl(s: AppSettings) {
  const a = s.audio;
  const q = new URLSearchParams({ gate: `${a.gateDb}`, loud: `${a.loudDb}`, shout: `${a.shoutDb}`, sens: `${a.sensitivity}` });
  if (s.fps !== 60) q.set('fps', `${s.fps}`);
  if (s.quality !== 1) q.set('quality', `${s.quality}`);
  if (a.source === 'obs') {
    q.set('src', 'obs');
    if (a.obsInput) q.set('obsInput', a.obsInput);
    if (a.obsPassword) q.set('obsPass', a.obsPassword);
    if (a.obsUrl !== 'ws://127.0.0.1:4455') q.set('obsUrl', a.obsUrl);
  }
  return `${OBS_ORIGIN}/?obs&${q.toString()}`;
}

const input = 'w-full rounded bg-white/10 px-2 py-1 text-[13px] placeholder:text-white/30';

function ObsStatusLine({ s }: { s: ObsAudioStatus }) {
  if (s.state === 'connected')
    return <p className="text-[11px] text-emerald-400">Connected ✓ {s.active ? `following “${s.active}”` : '— no audio source found in OBS'}</p>;
  if (s.state === 'connecting') return <p className="text-[11px] text-white/50">Connecting to OBS…</p>;
  if (s.state === 'error')
    return (
      <p className="text-[11px] leading-snug text-amber-300">
        {s.error} — retrying. In OBS: Tools → WebSocket Server Settings → Enable.
      </p>
    );
  return null;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // fallback for contexts without clipboard permission
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function Choice({ label, hint, options, value, onChange }: { label: string; hint: string; options: [number, string][]; value: number; onChange: (v: number) => void }) {
  return (
    <div title={hint}>
      <div className="mb-1 text-[13px]">{label}</div>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-1 text-[12px] font-medium">
        {options.map(([v, text]) => (
          <button key={v} type="button" onClick={() => onChange(v)} className={`rounded-md py-1 ${value === v ? 'bg-rose-600' : 'hover:bg-white/10'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const headerBtn = 'rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium hover:bg-white/20';

export function Panel(p: Props) {
  const a = p.settings.audio;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const url = obsUrl(p.settings);

  return (
    <aside className="fixed top-3 left-3 z-10 max-h-[calc(100%-24px)] w-72 space-y-3 overflow-y-auto rounded-xl bg-zinc-900/95 p-4 text-white shadow-2xl ring-1 ring-white/10">
      <header className="flex items-center gap-1.5">
        <h1 className="mr-auto text-sm font-bold">PengenTuberin</h1>
        <button
          type="button"
          onClick={p.onToggleMute}
          title="Mute the mouth (M)"
          className={`${headerBtn} ${p.muted ? 'bg-amber-500 text-black hover:bg-amber-400' : ''}`}
        >
          {p.muted ? 'Muted' : 'Mute'} <kbd className="opacity-50">M</kbd>
        </button>
        <button type="button" onClick={p.onHide} title="Hide this panel (H)" className={headerBtn}>
          Hide <kbd className="opacity-50">H</kbd>
        </button>
      </header>

      <Section title="Audio">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-1 text-[12px] font-medium">
          {(
            [
              ['browser', 'Browser mic'],
              ['obs', 'OBS audio'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => p.onAudio({ source: v })}
              className={`rounded-md py-1 ${a.source === v ? 'bg-rose-600' : 'hover:bg-white/10'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {a.source === 'browser' ? (
          <>
            <select className={input} value={a.deviceId} onChange={(e) => p.onAudio({ deviceId: e.target.value })}>
              <option value="">Default microphone</option>
              {p.mic.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Mic ${d.deviceId.slice(0, 5)}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={p.onStartMic}
              className={`w-full rounded-md py-1.5 text-[13px] font-semibold ${p.mic.status === 'running' ? 'bg-emerald-700' : 'bg-rose-600 hover:bg-rose-500'}`}
            >
              {p.mic.status === 'running' ? 'Mic running ✓' : p.mic.status === 'error' ? `Mic error: ${p.mic.error} — retry` : 'Start mic'}
            </button>
          </>
        ) : (
          <>
            <p className="text-[11px] leading-snug text-white/50">
              Follows an audio source in OBS through its WebSocket server — no mic permission needed in the browser source.
            </p>
            <input className={input} value={a.obsUrl} onChange={(e) => p.onAudio({ obsUrl: e.target.value })} placeholder="ws://127.0.0.1:4455" />
            <input
              className={input}
              type="password"
              value={a.obsPassword}
              onChange={(e) => p.onAudio({ obsPassword: e.target.value })}
              placeholder="WebSocket password (if enabled)"
            />
            <select className={input} value={a.obsInput} onChange={(e) => p.onAudio({ obsInput: e.target.value })}>
              <option value="">Auto (first microphone)</option>
              {[...new Set([...p.obs.inputs, ...(a.obsInput ? [a.obsInput] : [])])].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <ObsStatusLine s={p.obs} />
          </>
        )}
        <VoiceMeterView read={p.readMeter} gateDb={a.gateDb} loudDb={a.loudDb} shoutDb={a.shoutDb} onReset={p.onResetMeter} />
        <Slider label="Gate (mouth starts)" accent={MARK.gate} unit=" dB" value={a.gateDb} min={-70} max={-10} step={1} onChange={(v) => p.onAudio({ gateDb: v })} />
        <Slider label="Loud from" accent={MARK.loud} unit=" dB" value={a.loudDb} min={-50} max={-3} step={1} onChange={(v) => p.onAudio({ loudDb: v })} />
        <Slider label="Shout from" accent={MARK.shout} unit=" dB" value={a.shoutDb} min={-40} max={0} step={1} onChange={(v) => p.onAudio({ shoutDb: v })} />
        <Slider label="Sensitivity" value={a.sensitivity} min={1} max={20} step={0.5} onChange={(v) => p.onAudio({ sensitivity: v })} />
      </Section>

      <Section title="Plugins">
        {p.plugins.map((pl) => {
          const st = p.settings.plugins[pl.id];
          const expanded = open[pl.id] ?? false;
          return (
            <div key={pl.id} className="rounded-lg bg-white/5">
              <div className="flex items-center gap-2 pl-2.5">
                <Toggle checked={st.enabled} onChange={(v) => p.onPlugin(pl.id, { enabled: v })} ariaLabel={`Enable ${pl.name}`} />
                {/* the whole row (name + chevron) expands the plugin's settings */}
                <button
                  type="button"
                  className="flex flex-1 items-center rounded-r-lg py-2.5 pr-2.5 text-left text-[13px] hover:bg-white/5"
                  onClick={() => setOpen({ ...open, [pl.id]: !expanded })}
                  aria-expanded={expanded}
                >
                  <span className={st.enabled ? '' : 'text-white/50'}>{pl.name}</span>
                  <span className="ml-auto text-xs text-white/50">{expanded ? '▾' : '▸'}</span>
                </button>
              </div>
              {expanded && (
                <div className={`space-y-2 px-2.5 pb-2.5 ${st.enabled ? '' : 'opacity-40'}`}>
                  <p className="text-[11px] leading-snug text-white/50">{pl.description}</p>
                  {pl.settings.map((s) =>
                    s.type === 'range' ? (
                      <Slider
                        key={s.key}
                        label={s.label}
                        hint={s.hint}
                        value={st.settings[s.key] as number}
                        min={s.min}
                        max={s.max}
                        step={s.step}
                        onChange={(v) => p.onPlugin(pl.id, { settings: { [s.key]: v } })}
                      />
                    ) : (
                      <Toggle key={s.key} label={s.label} checked={st.settings[s.key] as boolean} onChange={(v) => p.onPlugin(pl.id, { settings: { [s.key]: v } })} />
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })}
        {!p.webgl && <p className="text-[11px] text-amber-300">WebGL unavailable — hair physics and jaw are off.</p>}
      </Section>

      <Section title="Display">
        <select
          className="w-full rounded bg-white/10 px-2 py-1 text-[13px]"
          value={p.settings.background}
          onChange={(e) => p.onBackground(e.target.value as Background)}
        >
          <option value="transparent">Transparent (OBS browser source)</option>
          <option value="green">Green screen</option>
          <option value="blue">Blue screen</option>
          <option value="dark">Dark (preview)</option>
        </select>
        <Choice
          label="Frame rate"
          hint="Lower = less CPU/GPU. 30 looks smooth on stream."
          options={FPS_OPTIONS.map((v) => [v, `${v} fps`])}
          value={p.settings.fps}
          onChange={(v) => p.onDisplay({ fps: v })}
        />
        <Choice
          label="Render quality"
          hint="Internal resolution. 50% is plenty for a 720p canvas and saves a lot of GPU."
          options={QUALITY_OPTIONS.map((v) => [v, `${v * 100}%`])}
          value={p.settings.quality}
          onChange={(v) => p.onDisplay({ quality: v })}
        />
        <div className="space-y-1.5 rounded-lg bg-white/5 p-2.5">
          <div className="text-[11px] text-white/60">
            OBS Browser Source URL (includes your audio settings{a.source === 'obs' && a.obsPassword ? ' and the WebSocket password' : ''})
          </div>
          <div className="flex gap-1.5">
            <code className="min-w-0 flex-1 truncate rounded bg-black/40 px-1.5 py-1 text-[11px] text-white/80" title={url}>
              {url}
            </code>
            <button
              type="button"
              onClick={() => {
                void copyText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className={`shrink-0 rounded px-2 text-[11px] font-semibold ${copied ? 'bg-emerald-600' : 'bg-rose-600 hover:bg-rose-500'}`}
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </button>
          </div>
          <div className="text-[10px] text-white/40">Run it with <code>mise run serve</code> (or scripts/obs.command).</div>
        </div>
      </Section>
    </aside>
  );
}
