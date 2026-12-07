import { drawEyes, drawMouth } from './face';
import type { Character, Frame, HairLayer, Vec2 } from './types';

export const MAX_STRANDS = 24;

/** Shader modes. */
const MODE_BACK_HAIR = 0; // flex grows with distance from the head center
const MODE_BANGS = 1; //     flex grows toward the tips (lower = looser)
const MODE_JAW = 2; //       face below the (tilted) mouth line moves down, most at the chin

function fragmentShader(ch: Character) {
  const d = ch.def;
  const S = d.size.toFixed(1);
  const a = (d.mouth.angleDeg * Math.PI) / 180;
  const f = (n: number) => n.toFixed(5);
  return /* glsl */ `
precision highp float;
varying vec2 v;
uniform sampler2D uTex;
uniform vec2 uDisp;
uniform float uWave, uT, uMode, uN;
uniform vec2 uTip[${MAX_STRANDS}], uRoot[${MAX_STRANDS}], uOff[${MAX_STRANDS}];

// per-strand bend: pixels between a strand's root and tip follow that tip's offset
vec2 strands(vec2 p) {
  vec2 acc = vec2(0.0); float ws = 0.0;
  for (int i = 0; i < ${MAX_STRANDS}; i++) {
    if (float(i) >= uN) break;
    vec2 dir = uTip[i] - uRoot[i]; float len = length(dir); dir /= len;
    vec2 q = p - uRoot[i];
    float along = dot(q, dir) / len;
    float across = dot(q, vec2(-dir.y, dir.x));
    float sig = 0.5 * len;
    float w = smoothstep(0.0, 1.0, along) * (1.0 - smoothstep(1.5, 2.2, along))
            * exp(-across * across / (2.0 * sig * sig));
    acc += w * uOff[i]; ws += w;
  }
  return acc / max(1.0, ws);
}

void main() {
  vec2 p = v * ${S};
  float flex;
  if (uMode < 0.5) {
    flex = smoothstep(250.0, 560.0, distance(p, vec2(${d.headCenter[0].toFixed(1)}, ${d.headCenter[1].toFixed(1)})));
  } else if (uMode < 1.5) {
    flex = smoothstep(380.0, 760.0, p.y);
  } else {
    vec2 m = p - vec2(${d.mouth.cx.toFixed(1)}, ${d.mouth.cy.toFixed(1)});
    float yl = -m.x * ${f(Math.sin(a))} + m.y * ${f(Math.cos(a))};
    flex = smoothstep(-4.0, 26.0, yl)
         * (1.0 - smoothstep(${d.jaw.falloff[0].toFixed(1)}, ${d.jaw.falloff[1].toFixed(1)}, abs(p.x - ${d.jaw.centerX.toFixed(1)})));
  }
  vec2 wave = vec2(sin(uT * 1.9 + p.y * 0.013), 0.35 * sin(uT * 1.4 + p.x * 0.011)) * uWave;
  vec2 disp = flex * (uDisp + wave);
  if (uMode < 1.5) disp += strands(p);
  gl_FragColor = texture2D(uTex, (p - disp) / ${S});
}`;
}

const VERTEX = /* glsl */ `
attribute vec2 p; varying vec2 v;
void main() { v = vec2((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

type Uniforms = Record<'uTex' | 'uDisp' | 'uWave' | 'uT' | 'uMode' | 'uN' | 'uTip' | 'uRoot' | 'uOff', WebGLUniformLocation | null>;

/**
 * Draws a Frame: body, then the head group (back hair, face with eyes/mouth, bangs).
 * Hair and jaw are warped on the GPU; everything else is plain canvas 2D.
 */
export class Renderer {
  private faceCanvas: HTMLCanvasElement;
  private faceCtx: CanvasRenderingContext2D;
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private u = {} as Uniforms;
  private tex: Partial<Record<HairLayer | 'face', WebGLTexture>> = {};
  private strandBuf = { tip: new Float32Array(MAX_STRANDS * 2), root: new Float32Array(MAX_STRANDS * 2), off: new Float32Array(MAX_STRANDS * 2) };
  readonly skin: string;

  /** Internal render size = character size × scale (lower = much less GPU work). */
  readonly scale: number;
  readonly outputSize: number;

  constructor(private ch: Character, useGL = true, scale = 1) {
    this.scale = scale;
    this.outputSize = Math.round(ch.def.size * scale);
    const R = this.outputSize;
    this.faceCanvas = Object.assign(document.createElement('canvas'), { width: R, height: R });
    this.faceCtx = this.faceCanvas.getContext('2d')!;
    this.skin = this.sampleSkin();
    if (useGL) {
      try {
        this.initGL();
      } catch (e) {
        console.warn('[renderer] WebGL unavailable, hair/jaw warp off', e);
        this.gl = null;
      }
    }
  }

  get webgl() {
    return this.gl !== null;
  }

  private sampleSkin() {
    const S = this.ch.def.size;
    const c = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d')!;
    c.drawImage(this.ch.layers.face, 0, 0);
    try {
      const [x, y] = this.ch.def.skinSample;
      const d = c.getImageData(x, y, 1, 1).data;
      return `rgb(${d[0]},${d[1]},${d[2]})`;
    } catch {
      return '#ffe8d6';
    }
  }

  render(ctx: CanvasRenderingContext2D, f: Frame) {
    const d = this.ch.def;
    const S = d.size;
    // face composite: face layer + eyes + mouth
    const fc = this.faceCtx;
    fc.setTransform(this.scale, 0, 0, this.scale, 0, 0); // draw in art coordinates
    fc.clearRect(0, 0, S, S);
    fc.drawImage(this.ch.layers.face, 0, 0);
    drawEyes(fc, d, this.ch.layers.face, this.skin, f.eyes);
    drawMouth(fc, d, this.skin, f.mouth);

    const p = f.pose;
    ctx.save();
    ctx.scale(this.scale, this.scale); // the output canvas is outputSize; everything below is in art coordinates
    // global: breathing + shake, pivot at the bottom center
    ctx.translate(S / 2 + p.shakeX, S + d.bottomSlack + p.shakeY);
    ctx.scale(1.04 - p.breathe * 0.5, 1.04 + p.breathe);
    ctx.translate(-S / 2, -S);

    ctx.save();
    ctx.translate(S / 2, S);
    ctx.rotate(p.bodyAngle);
    ctx.translate(-S / 2, -S);
    ctx.drawImage(this.ch.layers.body, 0, 0);
    ctx.restore();

    const [px, py] = d.neckPivot;
    ctx.save();
    ctx.translate(px + p.x, py + p.y);
    ctx.rotate(p.angle);
    ctx.scale(p.scale, p.scale);
    ctx.translate(-px, -py);
    this.drawWarped(ctx, 'back_hair', f.hair.backDisp, f.hair.wave, MODE_BACK_HAIR, f.hair.strands.back_hair, f.t);
    this.drawFace(ctx, f.jaw, f.t);
    this.drawWarped(ctx, 'bangs', f.hair.bangDisp, f.hair.wave * 0.5, MODE_BANGS, f.hair.strands.bangs, f.t);
    ctx.restore();

    ctx.restore();
  }

  private drawFace(ctx: CanvasRenderingContext2D, jaw: number, t: number) {
    const S = this.ch.def.size;
    if (!this.gl) return void ctx.drawImage(this.faceCanvas, 0, 0, S, S);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex.face!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.faceCanvas);
    this.drawWarped(ctx, 'face', [0, jaw], 0, MODE_JAW, [], t);
  }

  private drawWarped(ctx: CanvasRenderingContext2D, name: HairLayer | 'face', disp: Vec2, wave: number, mode: number, offsets: Vec2[], t: number) {
    const gl = this.gl;
    const S = this.ch.def.size;
    if (!gl || !this.glCanvas) {
      return void ctx.drawImage(name === 'face' ? this.faceCanvas : this.ch.layers[name], 0, 0, S, S);
    }
    const u = this.u;
    gl.viewport(0, 0, this.outputSize, this.outputSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[name]!);
    gl.uniform2f(u.uDisp, disp[0], disp[1]);
    gl.uniform1f(u.uWave, wave);
    gl.uniform1f(u.uT, t / 1000);
    gl.uniform1f(u.uMode, mode);
    const defs = name === 'face' ? [] : this.ch.tips[name].slice(0, MAX_STRANDS);
    const n = Math.min(defs.length, offsets.length);
    gl.uniform1f(u.uN, n);
    if (n) {
      const b = this.strandBuf;
      for (let i = 0; i < n; i++) {
        b.tip.set(defs[i].tip, i * 2);
        b.root.set(defs[i].root, i * 2);
        b.off.set(offsets[i], i * 2);
      }
      gl.uniform2fv(u.uTip, b.tip);
      gl.uniform2fv(u.uRoot, b.root);
      gl.uniform2fv(u.uOff, b.off);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.drawImage(this.glCanvas, 0, 0, S, S);
  }

  private initGL() {
    const R = this.outputSize;
    const canvas = Object.assign(document.createElement('canvas'), { width: R, height: R });
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true });
    if (!gl) return;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fragmentShader(this.ch)));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const n of ['uTex', 'uDisp', 'uWave', 'uT', 'uMode', 'uN', 'uTip', 'uRoot', 'uOff'] as const) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform1i(this.u.uTex, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const n of ['back_hair', 'bangs', 'face'] as const) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, n === 'face' ? this.faceCanvas : this.ch.layers[n]);
      this.tex[n] = t;
    }
    this.glCanvas = canvas;
    this.gl = gl;
  }
}
