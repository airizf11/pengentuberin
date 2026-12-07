import { fromDb, toDb } from './math';
import type { VoiceInput, VoiceTier } from './types';

/** Microphone input. Auto gain is off so loud vs. quiet stays measurable. */
export class MicInput {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array<ArrayBuffer> = new Float32Array(1024);

  get running() {
    return this.analyser !== null;
  }

  async start(deviceId?: string) {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });
    this.ctx = new AudioContext();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.buf = new Float32Array(this.analyser.fftSize);
    this.ctx.createMediaStreamSource(this.stream).connect(this.analyser);
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
    this.analyser = null;
  }

  /** Root-mean-square level, 0..1 (1 = digital full scale). */
  rms() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    return Math.sqrt(sum / this.buf.length);
  }

  static async devices() {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  }
}

export interface MeterSettings {
  gateDb: number;
  sensitivity: number;
  loudDb: number;
  shoutDb: number;
}

export interface MeterReading {
  db: number;
  dbSmooth: number;
  peak: number;
  peakHold: number;
  floor: number;
  tier: VoiceTier;
}

/**
 * Turns raw mic RMS into dBFS readings, a voice tier (silent/talking/loud/shouting)
 * and the 0..1 mouth target for the rig.
 */
export class VoiceMeter {
  reading: MeterReading = { db: -100, dbSmooth: -70, peak: -Infinity, peakHold: -70, floor: 0, tier: 0 };
  private cand: VoiceTier = 0;
  private candSince = 0;

  resetStats() {
    this.reading.peak = -Infinity;
    this.reading.floor = 0;
  }

  update(t: number, rms: number, s: MeterSettings, muted: boolean): VoiceInput {
    const r = this.reading;
    const db = Math.max(-100, toDb(rms));
    r.db = db;
    r.dbSmooth += (db - r.dbSmooth) * (db > r.dbSmooth ? 0.5 : 0.08); // fast up, slow down (VU-style)
    r.peak = Math.max(r.peak, db);
    r.peakHold = Math.max(db, r.peakHold - 0.25);
    r.floor = r.dbSmooth < r.floor ? r.dbSmooth : r.floor + 0.01; // follows the quietest moments

    const gate = fromDb(s.gateDb);
    const raw: VoiceTier = muted ? 0 : r.dbSmooth >= s.shoutDb ? 3 : r.dbSmooth >= s.loudDb ? 2 : rms > gate ? 1 : 0;
    // hold: step up after 120ms, step down after 350ms (no flicker)
    if (raw !== this.cand) {
      this.cand = raw;
      this.candSince = t;
    }
    if (this.cand !== r.tier && t - this.candSince > (this.cand > r.tier ? 120 : 350)) r.tier = this.cand;

    const target = muted ? 0 : Math.min(1, Math.max(0, rms - gate) * s.sensitivity * 4);
    return { target, tier: r.tier };
  }
}
