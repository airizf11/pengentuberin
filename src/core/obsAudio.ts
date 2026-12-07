import OBSWebSocket, { EventSubscription } from 'obs-websocket-js';

export interface ObsAudioConfig {
  url: string;
  password: string;
  /** Name of the OBS audio source to follow. Empty = first microphone input. */
  input: string;
}

export interface ObsAudioStatus {
  state: 'off' | 'connecting' | 'connected' | 'error';
  error?: string;
  inputs: string[]; // audio inputs OBS reports levels for
  active: string; // the input currently followed
}

// OBS input kinds that are microphones (macOS, Windows, Linux)
const MIC_KINDS = ['coreaudio_input_capture', 'wasapi_input_capture', 'pulse_input_capture', 'pipewire_audio_input_capture', 'alsa_input_capture'];

/**
 * Reads mic levels straight from OBS through its built-in WebSocket server
 * (OBS 28+: Tools → WebSocket Server Settings). No browser mic permission needed —
 * the character follows the audio source you already use in OBS, filters included.
 */
export class ObsAudioInput {
  status: ObsAudioStatus = { state: 'off', inputs: [], active: '' };
  onStatus: (s: ObsAudioStatus) => void = () => {};
  private obs: OBSWebSocket | null = null;
  private levels = new Map<string, number>();
  private micInputs: string[] = [];
  private cfg: ObsAudioConfig | null = null;
  private retry = 0;

  async connect(cfg: ObsAudioConfig) {
    this.disconnect();
    this.cfg = cfg;
    const obs = new OBSWebSocket();
    this.obs = obs;
    this.set({ state: 'connecting', error: undefined });

    obs.on('InputVolumeMeters', ({ inputs }) => {
      for (const inp of inputs) {
        const chans = (inp.inputLevelsMul as number[][] | undefined) ?? [];
        // [magnitude (RMS), peak, inputPeak] per channel → loudest channel's RMS
        this.levels.set(inp.inputName as string, chans.reduce((m, c) => Math.max(m, c[0] ?? 0), 0));
      }
      const names = [...this.levels.keys()];
      if (names.length !== this.status.inputs.length) this.set({ inputs: names, active: this.pick() });
    });
    obs.on('ConnectionClosed', (e) => {
      if (this.obs !== obs) return; // replaced or stopped on purpose
      this.set({ state: 'error', error: e.message || 'Connection closed' });
      this.scheduleRetry();
    });

    try {
      await obs.connect(cfg.url, cfg.password || undefined, {
        eventSubscriptions: EventSubscription.Inputs | EventSubscription.InputVolumeMeters,
      });
      const { inputs } = await obs.call('GetInputList');
      this.micInputs = inputs.filter((i) => MIC_KINDS.includes(i.inputKind as string)).map((i) => i.inputName as string);
      this.set({ state: 'connected', active: this.pick() });
    } catch (e) {
      if (this.obs !== obs) return;
      this.set({ state: 'error', error: (e as Error).message || 'Could not connect' });
      this.scheduleRetry();
    }
  }

  /** OBS may start after the page (or restart) — keep trying every 3 s. */
  private scheduleRetry() {
    clearTimeout(this.retry);
    const cfg = this.cfg;
    this.retry = window.setTimeout(() => cfg && void this.connect(cfg), 3000);
  }

  disconnect() {
    clearTimeout(this.retry);
    const obs = this.obs;
    this.obs = null;
    this.levels.clear();
    void obs?.disconnect();
    this.set({ state: 'off', inputs: [], active: '' });
  }

  /** RMS level (0..1) of the followed input. */
  rms() {
    return this.levels.get(this.status.active) ?? 0;
  }

  private pick() {
    const want = this.cfg?.input;
    if (want) return want;
    return this.micInputs.find((n) => this.levels.has(n)) ?? this.micInputs[0] ?? [...this.levels.keys()][0] ?? '';
  }

  private set(patch: Partial<ObsAudioStatus>) {
    this.status = { ...this.status, ...patch };
    this.onStatus(this.status);
  }
}
