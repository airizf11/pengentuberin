"""Split RizianArtS1.png into animation layers (original pixels, hidden areas filled).

Layers (back -> front):
  body.png       hoodie, shirt, neck (+ neck/hood filled in under the jaw)
  back_hair.png  all hair outside the face (+ hair filled in behind the face)
  face.png       face skin, eyes, nose, mouth, jaw outline (+ skin filled in under the bangs)
  bangs.png      hair strands hanging over the face

Run from the repo root: mise run layers   (or: python tools/build_layers.py)
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]          # repo root
SRC = ROOT / 'art' / 'RizianArtS1.png'               # private, git-ignored
OUT = ROOT / 'public' / 'character' / 'layers'       # private, git-ignored
PREVIEW = ROOT / 'art' / 'previews'
OUT.mkdir(parents=True, exist_ok=True); PREVIEW.mkdir(parents=True, exist_ok=True)

im = np.array(Image.open(SRC).convert('RGBA')).astype(np.int16)
H, W = im.shape[:2]
R, G, B, A = im[..., 0], im[..., 1], im[..., 2], im[..., 3]
mx, mn = im[..., :3].max(-1), im[..., :3].min(-1)
yy, xx = np.mgrid[0:H, 0:W]

def poly(points, dilate=0):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in points], fill=255)
    m = np.array(m) > 0
    return ndi.binary_dilation(m, iterations=dilate) if dilate else m

def box(x0, y0, x1, y1):
    return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)

# ---------- geometry (hand-measured on the 1200x1200 art) ----------
JAW = [(472, 858), (500, 887), (540, 906), (597, 930), (654, 946), (700, 949), (737, 940),
       (774, 908), (812, 867), (843, 832), (869, 793), (884, 760)]
FACE = JAW[::-1] + [(440, 812), (405, 780), (398, 700), (398, 480), (440, 450), (500, 400),
                    (600, 330), (700, 300), (780, 320), (850, 390), (895, 460), (892, 600), (884, 700)]
FACE = [(884, 760)] + FACE[1:]
NECK = [(x, y + 3) for x, y in JAW] + [(900, 763), (900, 1200), (440, 1200), (450, 960), (466, 900)]
EYES = [
    [(414, 643), (481, 620), (533, 606), (576, 607), (586, 618), (563, 655), (560, 716), (481, 731), (440, 718), (415, 682)],
    [(725, 578), (741, 565), (795, 545), (852, 538), (864, 541), (868, 582), (869, 630), (815, 657), (762, 666), (736, 639), (727, 614)],
]

# ---------- color classes ----------
alpha = A > 8
solid = A >= 100                     # semi-transparent edge pixels are assigned later by nearest neighbour
dark = solid & (mx < 115) & ((mx - mn) < 35)
red = solid & (R > 110) & (R - G > 60) & (R - B > 60)

faceP = poly(FACE)
neckP = poly(NECK)

# reference colors
cand = faceP & (mx > 200) & (R > G) & (G > B) & ((R - B) > 25)
skin = np.median(im[cand][:, :3], axis=0).astype(np.int16)
skinLike = alpha & (np.abs(im[..., :3] - skin).max(-1) < 28)
hairColor = np.median(im[dark & ~faceP & (yy < 600)][:, :3], axis=0).astype(np.int16)
hoodRed = np.median(im[red][:, :3], axis=0).astype(np.int16)
print('skin', skin, 'hair', hairColor, 'hood', hoodRed)

# ---------- body ----------
hood = ndi.binary_fill_holes(ndi.binary_closing(red, iterations=4))
hoodNear = ndi.binary_dilation(hood, iterations=8)
body = solid & ~dark & (hood | (hoodNear & ~faceP) | neckP)
# hoodie's dark outline + the nape hair tips resting on the hood: they stay with the body
# (tucked hair doesn't fly around; keeping them static avoids them 'popping' off the hood)
nape = box(370, 840, 500, 940)                              # nape hair tips on the hood
body |= solid & dark & ~faceP & (yy > 815) & (hoodNear | nape)
head = solid & ~body

# ---------- face vs bangs vs back hair ----------
thickVert = ndi.binary_opening(dark, structure=np.ones((11, 1)))   # >=11px tall dark runs = hair strands
feature = np.zeros_like(alpha)
for e in EYES:
    feature |= poly(e, dilate=4)
feature |= box(688, 718, 728, 762)                        # nose
feature |= box(588, 792, 762, 872)                        # mouth
feature |= box(395, 584, 585, 607) & ~thickVert           # crease above left eye (not the strand crossing it)
feature |= box(690, 506, 860, 530) & ~thickVert           # crease above right eye
edge = faceP & ~ndi.binary_erosion(faceP, iterations=9)
feature |= edge & (yy > 650) & (xx > 790)                 # right cheek / jaw outline

bangsCore = head & faceP & dark & ~feature
bangs = head & faceP & ndi.binary_dilation(bangsCore, iterations=3) & ~feature & ~skinLike
face = head & ~bangs & (faceP | (ndi.binary_dilation(faceP, iterations=6) & ~dark))
backHair = head & ~bangs & ~face

# semi-transparent pixels join the layer of their nearest solid neighbour
lab = np.zeros((H, W), np.uint8)
lab[body], lab[backHair], lab[face], lab[bangs] = 1, 2, 3, 4
_, (iy, ix) = ndi.distance_transform_edt(lab == 0, return_indices=True)
semi = alpha & ~solid
near = lab[iy, ix]
body |= semi & (near == 1); backHair |= semi & (near == 2); face |= semi & (near == 3); bangs |= semi & (near == 4)

# ---------- build RGBA layers ----------
def layer(mask):
    out = np.zeros_like(im)
    out[mask] = im[mask]
    return out

def fill_snap(lay, known, region):
    """Fill `region` with flat hood-red or skin, whichever the nearest known pixel is closer to."""
    region = region & ~known
    if not region.any():
        return
    _, (iy, ix) = ndi.distance_transform_edt(~known, return_indices=True)
    src = im[iy[region], ix[region], :3]
    isRed = (src[:, 0] > 100) & (src[:, 0] - src[:, 1] > 50)
    lay[region, :3] = np.where(isRed[:, None], hoodRed, skin)
    lay[region, 3] = 255

# body: fill hood holes (where hair sat on it) + neck/hood under the jaw
L_body = layer(body)
jawBand = np.zeros_like(alpha)
for x0, y0 in JAW:                         # band ~70px above the jaw curve
    jawBand |= (np.abs(xx - x0) < 30) & (yy > y0 - 70) & (yy < y0 + 15)
jawBand |= box(400, 780, 500, 900)          # behind the side lock / neck spikes
jawBand &= ndi.binary_dilation(faceP, iterations=4)   # only where the face hides it
underHair = head & ~faceP & (yy > 795) & ndi.binary_dilation(hood | neckP, iterations=30)  # hood/neck hidden under hair tips
fill_snap(L_body, body & solid, (hood & ~body & alpha) | jawBand | underHair)

# face: skin under the bangs
L_face = layer(face)
under = faceP & ~face & ~body
seam = under & ~ndi.binary_erosion(faceP, iterations=4)   # border where bangs meet back hair
L_face[under, :3] = skin; L_face[under, 3] = 255
L_face[seam, :3] = hairColor                                # hair color there so no skin line peeks through

# back hair: hair behind the face so tilting/swaying never shows a hole
L_back = layer(backHair)
behind = ndi.binary_dilation(faceP, iterations=4) & ~backHair & (yy < 800)
L_back[behind, :3] = hairColor; L_back[behind, 3] = 255

L_bangs = layer(bangs)

# the original hair is slightly see-through (alpha ~240); make solid hair opaque so it looks
# identical over skin, background or stream overlays
for L in (L_back, L_bangs):
    L[..., 3] = np.where(L[..., 3] >= 200, 255, L[..., 3])

for name, lay in [('body', L_body), ('back_hair', L_back), ('face', L_face), ('bangs', L_bangs)]:
    Image.fromarray(lay.clip(0, 255).astype(np.uint8)).save(OUT / f'{name}.png', optimize=True)

# ---------- previews ----------
seg = np.zeros((H, W, 3), np.uint8)
seg[body] = (200, 60, 60); seg[backHair] = (60, 60, 200); seg[face] = (240, 200, 160); seg[bangs] = (60, 200, 60)
Image.fromarray(seg).save(PREVIEW / 'segmentation.png')

comp = Image.new('RGBA', (W, H))
for n in ['body', 'back_hair', 'face', 'bangs']:
    comp.alpha_composite(Image.open(OUT / f'{n}.png'))
comp.save(PREVIEW / 'recomposed.png')
diff = np.abs(np.array(comp).astype(int) - im).max(-1)
print('recompose max diff on visible pixels:', int(diff[alpha].max()), ' pixels >8:', int((diff[alpha] > 8).sum()))
print('saved to', OUT)

# debug breakdown of mismatches
bad = (diff > 8) & alpha
for n, m in [('body', body), ('backHair', backHair), ('face', face), ('bangs', bangs)]:
    print(f'  mismatch in {n}: {int((bad & m).sum())}')
