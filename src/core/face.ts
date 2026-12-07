import type { CharacterDef, EyeDef, Frame, Vec2 } from './types';

const polyPath = (pts: Vec2[], scale = 1, center: Vec2 = [0, 0]) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => {
    const X = center[0] + (x - center[0]) * scale;
    const Y = center[1] + (y - center[1]) * scale;
    if (i) p.lineTo(X, Y);
    else p.moveTo(X, Y);
  });
  p.closePath();
  return p;
};

const centroid = (pts: Vec2[]): Vec2 => {
  const s = pts.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  return [s[0] / pts.length, s[1] / pts.length];
};

/** Draws eye states (blink, widen, "><" squeeze) over the face layer. */
export function drawEyes(c: CanvasRenderingContext2D, def: CharacterDef, faceImg: CanvasImageSource, skin: string, eyes: Frame['eyes']) {
  def.eyes.forEach((e, i) => {
    if (eyes.squeeze > 0.5) drawSqueeze(c, e, i, skin);
    else if (eyes.lid > 0) drawLid(c, e, eyes.lid, skin, def.size);
    else if (eyes.widen > 0.01) drawWiden(c, e, eyes.widen, faceImg);
  });
}

function coverEye(c: CanvasRenderingContext2D, e: EyeDef, skin: string) {
  const p = polyPath(e.poly);
  c.fillStyle = skin;
  c.fill(p);
  c.strokeStyle = skin;
  c.lineWidth = 4;
  c.stroke(p);
}

function drawLid(c: CanvasRenderingContext2D, e: EyeDef, lid: number, skin: string, size: number) {
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = '#111';
  if (lid >= 0.95) {
    coverEye(c, e, skin);
    const [a, b, d] = e.closed;
    c.strokeStyle = '#111';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(...a);
    c.quadraticCurveTo(...b, ...d);
    c.stroke();
  } else {
    // eyelid coming down from the top
    const lidY = e.top + (e.bottom - e.top) * lid;
    c.clip(polyPath(e.poly));
    c.fillStyle = skin;
    c.fillRect(0, 0, size, lidY);
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(0, lidY);
    c.lineTo(size, lidY);
    c.stroke();
  }
  c.restore();
}

/** Anime "><" eyes: left eye ">", right eye "<". */
function drawSqueeze(c: CanvasRenderingContext2D, e: EyeDef, index: number, skin: string) {
  c.save();
  coverEye(c, e, skin);
  const xs = e.poly.map((p) => p[0]);
  const [cx] = centroid(e.poly);
  const cy = (e.top + e.bottom) / 2 + 8;
  const w = (Math.max(...xs) - Math.min(...xs)) * 0.32;
  const h = (e.bottom - e.top) * 0.3;
  const dir = index === 0 ? 1 : -1;
  c.strokeStyle = '#111';
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(cx - dir * w, cy - h);
  c.lineTo(cx + dir * w, cy);
  c.lineTo(cx - dir * w, cy + h);
  c.stroke();
  c.restore();
}

/** Slightly bigger eyes (surprise / loud). */
function drawWiden(c: CanvasRenderingContext2D, e: EyeDef, widen: number, faceImg: CanvasImageSource) {
  const ctr = centroid(e.poly);
  c.save();
  c.clip(polyPath(e.poly, 1.18, ctr));
  c.translate(ctr[0], ctr[1]);
  c.scale(1 + 0.04 * widen, 1 + 0.12 * widen);
  c.translate(-ctr[0], -ctr[1]);
  c.drawImage(faceImg, 0, 0);
  c.restore();
}

/** Replaces the art's mouth with a drawn one that opens with the voice. */
export function drawMouth(c: CanvasRenderingContext2D, def: CharacterDef, skin: string, mouth: Frame['mouth']) {
  if (!mouth.enabled) return; // keep the original mouth from the art
  const m = def.mouth;
  const o = mouth.open;
  c.save();
  c.translate(m.cx, m.cy);
  c.rotate((m.angleDeg * Math.PI) / 180);
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(-2, 4, m.patchRx * (1 + 0.15 * mouth.widen), m.patchRy, 0, 0, Math.PI * 2);
  c.fill();

  const w = m.half * (1 - mouth.shape * 0.22 * o) * (1 + 0.18 * mouth.widen);
  const L: Vec2 = [-w, 2];
  const R: Vec2 = [w, -2];
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = '#111';
  c.lineWidth = 6;
  if (o < 0.06) {
    c.beginPath();
    c.moveTo(...L);
    c.quadraticCurveTo(-8, 14, ...R);
    c.stroke();
    c.restore();
    return;
  }
  const topY = -4 - o * 6;
  const botY = 12 + o * 42; // the jaw warp adds the rest of the opening
  const path = new Path2D();
  path.moveTo(...L);
  path.quadraticCurveTo(0, topY, ...R);
  path.quadraticCurveTo(-14, botY, ...L);
  path.closePath();
  c.save();
  c.clip(path);
  c.fillStyle = '#4a1a1e';
  c.fillRect(-140, -40, 280, 160);
  c.fillStyle = '#d9666a';
  c.beginPath();
  c.ellipse(-10, botY * 0.62 + 4, w * 0.55, 10 + o * 12, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(-140, -40);
  c.lineTo(140, -40);
  c.lineTo(140, topY + 13);
  c.lineTo(-140, topY + 15);
  c.fill();
  c.restore();
  c.stroke(path);
  c.restore();
}
