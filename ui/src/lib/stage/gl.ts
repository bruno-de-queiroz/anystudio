import { newCanvas, context2d, layer } from './canvas';
import { EMPTY, shade } from './colours';
import { lensOf, type Lens } from '../poses';
import { clayLight, distances, roomSides, triangles, vertices, type Shape } from './shape';
import { closedGaps, filled, type Surface } from './solid';
import type { Camera, RoomBoxGeo } from './types';

const VERTEX =
  'attribute vec3 p;attribute vec2 t;uniform vec3 e,r,u,f,s;varying vec2 v;varying float q;varying vec3 g;void main(){vec3 d=p-e;float z=dot(d,f);q=z;g=p;gl_Position=vec4(dot(d,r)*s.x,dot(d,u)*s.y,z*1.0033-s.z*2.,z);v=t;}';
/* c, h: the eye of the photo and what is to its right, for a picture that goes all around it. w: how wide the picture is for its height. Parts that are stretched more than 3 to 1, or seen from behind, become holes. i: so far around a point its outline is smoothed, which was cut out pixel by pixel. Where w is negative the stretched ones are left out, and a thing from behind stays whole. y: only how far it is, white at the first and black at the second distance. */
const FRAGMENT =
  '#extension GL_OES_standard_derivatives:enable\nprecision highp float;varying vec2 v;uniform sampler2D m;uniform float o,w;uniform vec3 c,h;uniform vec2 y,i;varying float q;varying vec3 g;float there(vec2 a){return texture2D(m,v+a*i).a+texture2D(m,v-a*i).a;}void look(){if(o>0.&&(q>o||g.y<.15))discard;if(dot(h,h)>0.){vec3 d=normalize(g-c);gl_FragColor=texture2D(m,vec2(atan(dot(d,h),dot(d,vec3(h.z,0.,-h.x)))/6.28318531+.5,.5-asin(d.y)/3.14159265));return;}vec2 a=dFdx(v)*vec2(abs(w),1.),b=dFdy(v)*vec2(abs(w),1.);float n=a.y*b.x-a.x*b.y;gl_FragColor=texture2D(m,v);if(i.x>0.)gl_FragColor.a=(gl_FragColor.a+there(vec2(1.,0.))+there(vec2(0.,1.))+there(vec2(.7,.7))+there(vec2(.7,-.7)))/9.;if(w!=0.&&dot(a,a)+dot(b,b)>3.33*(w<0.?abs(n):n)){if(w<0.)discard;gl_FragColor=vec4(EMPTY,1.);}}void main(){look();if(gl_FragColor.a<.5)discard;gl_FragColor.a=1.;if(y.x>0.)gl_FragColor=vec4(vec3(y.y>0.?(y.y-q)/(y.y-y.x):y.x/q),1.);}'.replace(
    'EMPTY',
    [1, 3, 5].map((i) => (parseInt(EMPTY.slice(i, i + 2), 16) / 255).toFixed(4)).join(),
  );
const ROUND = 2; // pixels of a look
const NEAR = 0.35;
const SLIT = 0.065; // of the height of a thing. A wider gap is an opening, as in a shelf
const BAY = 0.2; // the same, where another side is seen in it
const GIVE = 0.03; // of its distance: a thing is taken for that much farther away than it is, or somebody who sits on it sinks in
const COARSE = 4; // pixels, to look for slits
const MAX_TEXTURE = 4096;
const CLAY: Ramp = ['#2e2f33', '#8f9095', '#e4e4e6'];

type Ramp = [dark: string, middle: string, bright: string];

export interface Mesh {
  vb: WebGLBuffer;
  ib: WebGLBuffer;
  tx: WebGLTexture;
  n: number;
  firm?: number; // see Surface
  whole?: number;
  round?: [number, number]; // of the width and the height of its picture
}

type Eye = Pick<Lens, 'eye' | 'right' | 'up' | 'forward' | 'scale'>;

export interface MeshDraw {
  before?: number;
  over?: boolean;
  inside?: boolean; // only the insides of the walls are drawn
  around?: Lens; // the picture goes all around this eye
  depth?: [near: number, far: number]; // in the place of its look: how far it is, near is white. far 0: it goes on to the horizon
  near?: number; // what is nearer than this, in metres, is left out
  clean?: number; // width / height of the picture: what is stretched too far is left out
}

export class Renderer {
  private readonly canvas = newCanvas(1, 1);
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;

  constructor() {
    const g = this.canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true, stencil: true });
    if (!g) throw new Error('This browser cannot draw the place in 3D.');
    g.getExtension('OES_standard_derivatives');
    const p = g.createProgram()!;
    for (const [type, source] of [
      [g.VERTEX_SHADER, VERTEX],
      [g.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = g.createShader(type)!;
      g.shaderSource(shader, source);
      g.compileShader(shader);
      g.attachShader(p, shader);
    }
    g.linkProgram(p);
    g.useProgram(p);
    this.gl = g;
    this.program = p;
  }

  mesh(from: Camera, shape: Shape, picture: HTMLImageElement | HTMLCanvasElement, bare: boolean): Mesh {
    const D = distances(shape.P, lensOf(from, 16, 9).eye);
    const { cells, index } = triangles(shape, D);
    return this.load(new Float32Array(vertices(shape, bare ? clayLight(shape, D, cells) : null)), new Uint16Array(index), bare ? ramp(CLAY) : texture(picture));
  }

  walls(box: RoomBoxGeo, picture: HTMLImageElement | HTMLCanvasElement): Mesh {
    const { P, uv, index } = roomSides(box);
    return this.load(new Float32Array(P.flatMap((q, i) => [...q, ...(uv?.[i] ?? [0, 0])])), new Uint16Array(index), texture(picture));
  }

  /* light: from 0 to 1 for each point */
  body(points: Float32Array, light: Float32Array, index: Uint16Array, colour: string): Mesh {
    const V = new Float32Array(light.length * 5);
    for (let i = 0; i < light.length; i++) V.set([points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!, light[i]!, 0.5], i * 5);
    return this.load(V, index, ramp([shade(colour, 0.2), shade(colour, 0.85), shade(colour, 1.35)]));
  }

  solid({ points, index, firm, whole }: Surface, look: HTMLImageElement): Mesh {
    return { ...this.load(points, index, look), firm, whole, round: [ROUND / look.naturalWidth, ROUND / look.naturalHeight] }; // a canvas would forget its colour beyond the outline
  }

  private load(V: Float32Array, index: Uint16Array, skin: HTMLCanvasElement | HTMLImageElement): Mesh {
    const g = this.gl;
    const vb = g.createBuffer()!;
    const ib = g.createBuffer()!;
    const tx = g.createTexture()!;
    g.bindBuffer(g.ARRAY_BUFFER, vb);
    g.bufferData(g.ARRAY_BUFFER, V, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, index, g.STATIC_DRAW);
    g.bindTexture(g.TEXTURE_2D, tx);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, skin);
    for (const [n, v] of [
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
      [g.TEXTURE_MIN_FILTER, g.LINEAR],
    ] as const)
      g.texParameteri(g.TEXTURE_2D, n, v);
    return { vb, ib, tx, n: index.length };
  }

  draw(ctx: CanvasRenderingContext2D, m: Mesh, cam: Camera, W: number, H: number, how: MeshDraw = {}): void {
    this.begin(W, H, !!how.before || !!how.over);
    this.put(m, lensOf(cam, W, H), W, H, how);
    ctx.drawImage(this.canvas, 0, 0, W, H);
  }

  /** The same, without what is behind these. tall: the measure of each. */
  drawBehind(ctx: CanvasRenderingContext2D, m: Mesh, cam: Camera, W: number, H: number, things: { sides: Mesh[]; lens: Eye; tall: number; inside?: boolean }[]): void {
    const { gl: g } = this;
    this.begin(W, H, true);
    g.colorMask(false, false, false, false);
    for (const { sides, lens, tall, inside } of things) for (const side of sides) this.put({ ...side, n: side.whole ?? side.n }, lens, W, H, { over: true, inside, near: (NEAR / tall) * (1 - GIVE) });
    g.colorMask(true, true, true, true);
    this.put(m, lensOf(cam, W, H), W, H, { over: true });
    ctx.drawImage(this.canvas, 0, 0, W, H);
  }

  /** The sides of one thing, all with its own measure: tall. What the first one does not show is seen in the others. They never fit to the pixel, so a seam of theirs would be a scratch in it. outlined: the first one has the whole outline, and the others only fill what is missing inside of it, or their edges would stand beside its own. Slits that none of them shows are closed. */
  drawSides(ctx: CanvasRenderingContext2D, sides: Mesh[], lens: Eye, tall: number, W: number, H: number, clean: number, outlined: boolean, depth: MeshDraw['depth'] = [0, 0]): void {
    const { width, height } = ctx.canvas;
    const [first, ...others] = sides.map((m) => ({ ...m, n: m.whole! }));
    const both = (m: Mesh) => [{ m, clean }, { m, clean: 0 }];
    const draw = (passes: { m: Mesh; clean: number }[]) => {
      const { gl: g } = this;
      this.begin(W, H, true);
      g.enable(g.STENCIL_TEST);
      g.stencilOp(g.KEEP, g.KEEP, g.REPLACE);
      passes.forEach((pass, k) => {
        g.stencilFunc(g.GEQUAL, passes.length - k, 255); // only where none was drawn before
        this.put(pass.m, lens, W, H, { over: true, clean: pass.clean, near: NEAR / tall, depth: [depth[0] / tall, depth[1] / tall] });
      });
      g.disable(g.STENCIL_TEST);
    };
    draw(outlined ? both(first!) : [first!, ...others.map((m) => ({ ...m, n: m.firm! }))].flatMap(both));
    ctx.drawImage(this.canvas, 0, 0, width, height);
    const [w, h] = [Math.round(width / COARSE), Math.round(height / COARSE)];
    const k = layer(w, h)[1];
    const high = (lens.scale * h) / H / Math.hypot(lens.eye[0], lens.eye[1] - 0.5, lens.eye[2]);
    const fill = (gap: number, passes: { m: Mesh; clean: number }[], holes = (shut: Uint8Array) => shut) => {
      k.clearRect(0, 0, w, h);
      k.drawImage(ctx.canvas, 0, 0, w, h);
      const pixels = k.getImageData(0, 0, w, h);
      const there = Uint8Array.from({ length: w * h }, (_, i) => (pixels.data[i * 4 + 3]! > 127 ? 1 : 0));
      const within = holes(closedGaps(there, w, h, Math.round((high * gap) / 2)));
      within.forEach((v, i) => (pixels.data[i * 4 + 3] = v * 255));
      k.putImageData(pixels, 0, 0);
      draw(passes);
      const [more, s] = layer(width, height);
      s.drawImage(this.canvas, 0, 0, width, height);
      s.globalCompositeOperation = 'destination-in';
      s.drawImage(k.canvas, 0, 0, width, height);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.drawImage(more, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    };
    if (outlined && others.length) fill(BAY, others.flatMap(both), (shut) => filled(shut, w, h));
    fill(SLIT, sides.map((m) => ({ m, clean: 0 })));
  }

  private begin(W: number, H: number, clear: boolean): void {
    const { canvas: v, gl: g } = this;
    v.width = W;
    v.height = H;
    g.viewport(0, 0, W, H);
    if (clear) g.clearColor(0, 0, 0, 0);
    else g.clearColor(0.47, 0.475, 0.49, 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT | g.STENCIL_BUFFER_BIT);
  }

  private put(m: Mesh, L: Eye, W: number, H: number, how: MeshDraw): void {
    const { gl: g, program: p } = this;
    const { before = 0, over = false, clean = 0, around, depth = [0, 0], near = NEAR, inside = false } = how;
    const un = (n: string) => g.getUniformLocation(p, n);
    g.uniform1f(un('o'), before);
    g.uniform1f(un('w'), over ? -clean : clean);
    g.uniform3fv(un('c'), around?.eye ?? [0, 0, 0]);
    g.uniform3fv(un('h'), around?.right ?? [0, 0, 0]);
    g.uniform2fv(un('y'), depth);
    g.uniform2fv(un('i'), m.round ?? [0, 0]);
    if (inside) g.enable(g.CULL_FACE);
    else g.disable(g.CULL_FACE);
    g.enable(g.DEPTH_TEST);
    g.bindBuffer(g.ARRAY_BUFFER, m.vb);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.ib);
    g.bindTexture(g.TEXTURE_2D, m.tx);
    for (const [n, size, offset] of [
      ['p', 3, 0],
      ['t', 2, 12],
    ] as const) {
      const at = g.getAttribLocation(p, n);
      g.enableVertexAttribArray(at);
      g.vertexAttribPointer(at, size, g.FLOAT, false, 20, offset);
    }
    g.uniform3fv(un('e'), L.eye);
    g.uniform3fv(un('r'), L.right);
    g.uniform3fv(un('u'), L.up);
    g.uniform3fv(un('f'), L.forward);
    g.uniform3f(un('s'), (2 * L.scale) / W, (2 * L.scale) / H, near);
    g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0);
  }

  free(m: Mesh): void {
    this.gl.deleteBuffer(m.vb);
    this.gl.deleteBuffer(m.ib);
    this.gl.deleteTexture(m.tx);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function ramp([dark, middle, bright]: Ramp): HTMLCanvasElement {
  const s = newCanvas(128, 4);
  const x = context2d(s);
  const shades = x.createLinearGradient(0, 0, 128, 0);
  shades.addColorStop(0, dark);
  shades.addColorStop(0.55, middle);
  shades.addColorStop(1, bright);
  x.fillStyle = shades;
  x.fillRect(0, 0, 128, 4);
  return s;
}

function texture(picture: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  if (picture instanceof HTMLCanvasElement) return picture;
  const k = Math.min(1, MAX_TEXTURE / Math.max(picture.naturalWidth, picture.naturalHeight));
  const s = newCanvas(picture.naturalWidth * k, picture.naturalHeight * k);
  context2d(s).drawImage(picture, 0, 0, s.width, s.height);
  return s;
}
