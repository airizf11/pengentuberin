"""Find the pointy hair tips in the layers -> rig/layers/tips.json (+ _tips.png preview).

Back hair: peaks of the silhouette's radial profile around the head center.
Bangs: lowest points of the strands hanging over the face.
Run after build_layers.py (mise run layers does both).
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
L = ROOT / 'public' / 'character' / 'layers'
PREVIEW = ROOT / 'art' / 'previews'
CX, CY = 630, 470

def alpha(name):
    return np.array(Image.open(L / f'{name}.png'))[..., 3] > 128

def boundary(m):
    return m & ~ndi.binary_erosion(m)

def peaks(profile, window, min_prom, circular=False):
    n = len(profile); out = []
    for i in range(n):
        v = profile[i]
        if not np.isfinite(v):
            continue
        idx = [(i + k) % n if circular else i + k for k in range(-window, window + 1)]
        idx = [j for j in idx if 0 <= j < n]
        win = profile[idx]
        if v < np.nanmax(win):
            continue
        left = profile[[j for j in idx if (j - i) % n > n // 2 or (not circular and j < i)]] if circular else profile[max(0, i - window):i]
        right = profile[[j for j in idx if 0 < (j - i) % n <= n // 2]] if circular else profile[i + 1:i + window + 1]
        if len(left) == 0 or len(right) == 0:
            continue
        if np.all(np.isnan(left)) or np.all(np.isnan(right)):
            continue
        prom = v - max(np.nanmin(left), np.nanmin(right))
        if prom >= min_prom:
            out.append((i, prom))
    # drop duplicates on plateaus
    res = []
    for i, p in out:
        if not res or (i - res[-1][0]) > 3:
            res.append((i, p))
    return res

tips = {'back': [], 'bangs': []}

# ---------- back hair (original hair only, ignore the filler behind the face) ----------
back = alpha('back_hair')
face = alpha('face')
b = boundary(back) & ~ndi.binary_dilation(face, iterations=3)
ys, xs = np.nonzero(b)
ang = (np.degrees(np.arctan2(ys - CY, xs - CX)) + 360) % 360
r = np.hypot(xs - CX, ys - CY)
BINS = 720
prof = np.full(BINS, np.nan); arg = np.full(BINS, -1)
bi = (ang * 2).astype(int) % BINS
for k in range(len(r)):
    if not (prof[bi[k]] >= r[k]):
        prof[bi[k]] = r[k]; arg[bi[k]] = k
cands = sorted(peaks(prof, window=14, min_prom=12, circular=True), key=lambda q: -q[1])[:22]
for i, prom in sorted(cands):
    k = arg[i]; x, y = int(xs[k]), int(ys[k])
    if 50 < (ang[k]) < 130:          # pointing down into the body
        continue
    # spike direction from the hair mass just behind the tip (not just radial)
    yy0, xx0 = max(0, y - 70), max(0, x - 70)
    win = np.argwhere(back[yy0:y + 71, xx0:x + 71]) + [yy0, xx0]
    win = win[np.hypot(win[:, 0] - y, win[:, 1] - x) < 70]
    c = win.mean(0) if len(win) > 30 else np.array([CY, CX], float)
    d = np.array([x - c[1], y - c[0]], float); d /= max(1e-6, np.linalg.norm(d))
    ln = float(np.clip(prom * 2.0, 55, 170))
    tips['back'].append({'tip': [x, y], 'root': [round(x - d[0] * ln), round(y - d[1] * ln)], 'len': round(ln)})

# ---------- bangs ----------
bangs = alpha('bangs')
H, W = bangs.shape
low = np.full(W, np.nan)
for x in range(W):
    col = np.nonzero(bangs[:, x])[0]
    if len(col):
        low[x] = col.max()
for i, prom in peaks(low, window=16, min_prom=18):
    x, y = i, int(low[i])
    near = np.argwhere(bangs[max(0, y - 80):y - 10, max(0, x - 40):x + 40])
    if len(near) < 20:
        continue
    cy_, cx_ = near.mean(0) + [max(0, y - 80), max(0, x - 40)]
    d = np.array([x - cx_, y - cy_], float); d /= max(1e-6, np.linalg.norm(d))
    ln = float(np.clip(prom * 1.3, 50, 160))
    tips['bangs'].append({'tip': [x, y], 'root': [round(x - d[0] * ln), round(y - d[1] * ln)], 'len': round(ln)})

# hand-placed tips the detector misses (curled ahoge on top)
EXTRA_BACK = [{'tip': [497, 12], 'root': [370, 125], 'len': 170}]
tips['back'] += EXTRA_BACK

(L / 'tips.json').write_text(json.dumps(tips, indent=1))
print('back tips:', len(tips['back']), ' bangs tips:', len(tips['bangs']))

# preview
im = Image.open(PREVIEW / 'recomposed.png').convert('RGBA')
bg = Image.new('RGBA', im.size, (60, 160, 220, 255)); bg.alpha_composite(im)
d = ImageDraw.Draw(bg)
for kind, col in (('back', (255, 0, 255)), ('bangs', (0, 255, 0))):
    for t in tips[kind]:
        d.line([tuple(t['root']), tuple(t['tip'])], fill=col, width=4)
        x, y = t['tip']; d.ellipse([x - 8, y - 8, x + 8, y + 8], outline=col, width=4)
bg.convert('RGB').save(PREVIEW / 'tips.png')
