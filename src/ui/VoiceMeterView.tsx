import { useEffect, useState } from 'react';
import type { MeterReading } from '../core/audio';

const DB_MIN = -70;
const pct = (db: number) => Math.min(100, Math.max(0, ((db - DB_MIN) / -DB_MIN) * 100));
const TIERS = ['Silent', 'Talking', 'Loud', 'Shouting'];
const TIER_STYLE = ['bg-white/15', 'bg-emerald-600', 'bg-amber-400 text-black', 'bg-red-600'];
const FILL = ['#4caf50', '#4caf50', '#fbbf24', '#ef4444'];
export const MARK = { gate: '#9e9e9e', loud: '#fbbf24', shout: '#ef4444' };

/** Live dBFS meter. Polls the reading ~15×/s instead of re-rendering every frame. */
export function VoiceMeterView(props: { read: () => MeterReading; gateDb: number; loudDb: number; shoutDb: number; onReset: () => void }) {
  const { read, gateDb, loudDb, shoutDb, onReset } = props;
  const [r, setR] = useState<MeterReading>(() => ({ ...read() }));
  useEffect(() => {
    const id = setInterval(() => setR({ ...read() }), 66);
    return () => clearInterval(id);
  }, [read]);

  return (
    <div>
      <div className="flex items-center gap-2 tabular-nums">
        <span className="min-w-12 text-lg font-bold">{r.db <= DB_MIN ? '−∞' : r.db.toFixed(0)}</span>
        <span className="text-xs text-white/60">dBFS</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${TIER_STYLE[r.tier]}`}>{TIERS[r.tier]}</span>
      </div>
      <div className="relative mt-1.5 h-3.5 overflow-hidden rounded bg-white/10">
        <div className="absolute inset-y-0 left-0 transition-[background]" style={{ width: `${pct(r.dbSmooth)}%`, background: FILL[r.tier] }} />
        <div className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${pct(r.peakHold)}%` }} />
        {(
          [
            [gateDb, MARK.gate],
            [loudDb, MARK.loud],
            [shoutDb, MARK.shout],
          ] as const
        ).map(([db, col]) => (
          <div key={col} className="absolute -inset-y-0.5 w-0.5" style={{ left: `${pct(db)}%`, background: col }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-white/40">
        {[-70, -56, -42, -28, -14, 0].map((v) => (
          <span key={v}>{v}</span>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-1 text-[11px] text-white/60 tabular-nums">
        floor {r.floor.toFixed(0)} dB · peak {Number.isFinite(r.peak) ? `${r.peak.toFixed(0)} dB` : '–'}
        <button type="button" onClick={onReset} className="ml-auto rounded bg-white/15 px-1.5 py-px text-[10px] hover:bg-white/25">
          reset
        </button>
      </div>
    </div>
  );
}
