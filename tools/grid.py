# Usage: grid.py <img> <out> <x0> <y0> <x1> <y1> [scale] [step]
import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
x0, y0, x1, y1 = map(int, sys.argv[3:7])
scale = float(sys.argv[7]) if len(sys.argv) > 7 else 1
step = int(sys.argv[8]) if len(sys.argv) > 8 else 50
im = Image.open(src).convert('RGBA')
bg = Image.new('RGBA', im.size, (60, 160, 220, 255)); bg.alpha_composite(im)
c = bg.crop((x0, y0, x1, y1)).resize((int((x1-x0)*scale), int((y1-y0)*scale)), Image.NEAREST)
d = ImageDraw.Draw(c)
for x in range((x0 // step + 1) * step, x1, step):
    X = (x - x0) * scale; d.line([(X, 0), (X, c.height)], fill=(255, 0, 255, 255) if x % 100 == 0 else (255, 160, 255, 160), width=1)
    d.text((X + 2, 2), str(x), fill=(255, 0, 255, 255))
for y in range((y0 // step + 1) * step, y1, step):
    Y = (y - y0) * scale; d.line([(0, Y), (c.width, Y)], fill=(0, 200, 0, 255) if y % 100 == 0 else (120, 255, 120, 160), width=1)
    d.text((2, Y + 2), str(y), fill=(0, 120, 0, 255))
c.convert('RGB').save(out)
