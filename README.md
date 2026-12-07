# PengenTuberin

A layered PNGTuber for OBS that makes a **single character image** feel alive — lip sync with a moving jaw, natural blinking, head motion, voice-driven expressions and per-strand hair physics. Runs in the browser, shows up in OBS as a transparent Browser Source.

> *PengenTuberin* — Indonesian slang, roughly "wanna get tuber'd": **PNG** + **Tuber** + the *-in* suffix.

## Features

All features are **plugins** you can switch on/off and tune live from the panel:

| Plugin | What it does |
|---|---|
| Idle motion | Gentle head sway and breathing |
| Talk nods | Nods on stressed syllables, leans in while speaking |
| Lip sync | Mouth opens with your voice, shape varies like syllables |
| Voice expressions | Loud → wider eyes & mouth. Shouting → `><` eyes, head pushed forward, shake, hair burst |
| Blink | Random natural blinks, occasional double blink |
| Jaw | Chin and jaw line drop as the mouth opens |
| Hair physics | Hair lags behind the head; every pointy strand settles with gravity, flutters while talking and swings on head moves |

Plus a **dBFS voice meter** with adjustable *gate / loud / shout* thresholds, so expressions match your mic and voice.

## Quick start

Requires [mise](https://mise.jdx.dev) (installs Node, pnpm and Python for you).

```sh
mise install
pnpm install
mise run dev        # dev server with hot reload → http://localhost:5173
```

You also need a character in `public/character/` (not included — see [docs/character.md](docs/character.md)).

### Use it in OBS

```sh
mise run serve      # build + serve on http://localhost:8787
```

Or double-click `scripts/obs.command`: it starts the server, opens OBS, and keeps the server running in that Terminal window (close it or press Ctrl+C to stop). `scripts/stop.command` stops a server started any other way.

**Audio source — pick one in the panel:**

- **OBS audio (recommended):** the character follows an audio source you already have in OBS (filters included), so the browser source needs no mic permission and no clicking.
  In OBS: *Tools → WebSocket Server Settings → Enable WebSocket server* (note the password, or turn authentication off).
  In the panel: choose **OBS audio**, enter the password, pick your mic source (or leave *Auto*).
- **Browser mic:** the page opens the mic itself. OBS must be started with
  `open -a OBS --args --enable-media-stream` (obs.command does this).

Then:

1. Click **Copy** next to the OBS URL in the panel (it carries your audio settings).
2. Add a **Browser Source** with that URL, size `1200 × 1200`, and untick *Shutdown source when not visible*.
3. To tweak settings inside OBS: right-click the source → **Interact** → press `H`.

Keys: `H` show/hide panel · `M` mute the mouth.

### URL options

| Param | Effect |
|---|---|
| `?obs` | Transparent background, panel hidden, mic starts automatically |
| `?bg=transparent\|green\|blue\|dark` | Background |
| `?fps=30&quality=0.5` | Frame-rate cap and internal render size — big CPU/GPU savings on weaker machines |
| `?gate=-30&loud=-14&shout=-8&sens=7` | Audio thresholds (dBFS) |
| `?src=obs&obsInput=Mic/Aux&obsPass=…` | Take mic levels from an OBS audio source (`obsUrl=` if not `ws://127.0.0.1:4455`) |
| `?blink=0` | Turn a plugin off (`=1` on). Works with any plugin id |
| `?hair-physics.strength=1.5` | Set any plugin setting |

URL options apply to that session only and are not saved.
Debug: `?test` (fake voice), `?tier=0..3` (force a voice tier), `?open=0..1`, `?lid=0..1`, `?nogl`.

## Project structure

```
src/
  core/       engine: types, rig (plugin host, fixed 60 Hz tick), WebGL renderer, face drawing, audio
  plugins/    one file per feature — add a plugin to plugins/index.ts and it appears in the panel
  ui/         React + Tailwind control panel
  app/        App wiring and settings (localStorage + URL overrides)
tools/        Python scripts that build the character layers from the source art
public/character/   your character (git-ignored)
art/                source art + previews (git-ignored)
```

### Writing a plugin

```ts
import type { Plugin } from '../core/types';

export const wiggle: Plugin = {
  id: 'wiggle',
  name: 'Wiggle',
  description: 'Example plugin.',
  order: 25, // runs after talk nods, before lip sync
  defaultEnabled: false,
  settings: [{ key: 'amount', label: 'Amount', type: 'range', min: 0, max: 2, step: 0.1, default: 1 }],
  create: () => ({
    tick(frame, s) {
      frame.pose.angle += 0.01 * (s.amount as number) * Math.sin(frame.t / 200);
    },
  }),
};
```

Each tick the rig starts from a neutral `Frame` and every enabled plugin, in `order`, adds its part (pose, mouth, eyes, jaw, hair). The animation is deterministic (seeded random), so it can later be replayed frame by frame — e.g. for rendering videos with Remotion.

## Tech

Vite · React 19 · TypeScript · Tailwind CSS 4 · WebGL · Web Audio · Python (numpy/scipy/Pillow) for layer tooling.

## License

Code: [MIT](LICENSE). The character artwork is **not** part of this repository and not covered by the license.
