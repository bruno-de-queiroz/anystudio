/* What costs time: pictures, shapes, cut-outs and meshes. Each is made once for its inputs, kept up to a limit,
   and whoever draws is told when something has arrived */
import { Cache } from './cache';
import { context2d, newCanvas } from './canvas';
import { cutOuts } from './cutouts';
import { Renderer, type Mesh, type MeshDraw } from './gl';
import { decodeShape, type Shape } from './shape';
import type { Camera, ScenePlace, StageScene } from './types';

/* null: on the way. false: it could not be made */
type Slot<T> = T | null | false;

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function loadShape(url: string): Promise<Shape> {
  const m = await loadImage(url);
  const w = m.naturalWidth / 3;
  const h = m.naturalHeight;
  const g = context2d(newCanvas(w * 3, h), { willReadFrequently: true });
  g.drawImage(m, 0, 0);
  return decodeShape(g.getImageData(0, 0, w * 3, h).data, w, h);
}

export class Resources {
  private readonly pictures = new Cache<{ value: Slot<HTMLImageElement> }>(32);
  private readonly shapes = new Cache<{ value: Slot<Shape> }>(8);
  private readonly cuts = new Cache<{ value: Slot<HTMLCanvasElement[]> }>(64);
  private renderer: Renderer | null = null;
  private readonly meshes = new Cache<Mesh>(8, (m) => this.renderer?.free(m));
  private readonly listeners = new Set<() => void>();
  private readonly pending = new Set<Promise<void>>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private later<T>(box: Cache<{ value: Slot<T> }>, key: string, make: () => Promise<T>): Slot<T> {
    let slot = box.get(key);
    if (!slot) {
      const made = box.set(key, (slot = { value: null }));
      const job: Promise<void> = make()
        .then(
          (v) => void (made.value = v),
          () => void (made.value = false),
        )
        .then(() => {
          this.pending.delete(job);
          this.listeners.forEach((tell) => tell());
        });
      this.pending.add(job);
    }
    return slot.value;
  }

  picture(url: string): HTMLImageElement | null {
    return this.later(this.pictures, url, () => loadImage(url)) || null;
  }

  shape(url: string): Shape | null {
    return this.later(this.shapes, url, () => loadShape(url)) || null;
  }

  /** The pieces of a sheet; row: a prop sheet. */
  cutOuts(url: string, row = false): HTMLCanvasElement[] | null {
    return this.later(this.cuts, `${row ? 'row ' : ''}${url}`, async () => cutOuts(await loadImage(url), row)) || null;
  }

  /** The same, once they are cut. Empty when the picture could not be read. */
  async cutOutsLoaded(url: string, row = false): Promise<HTMLCanvasElement[]> {
    this.cutOuts(url, row);
    while (this.pending.size) await Promise.all(this.pending);
    return this.cutOuts(url, row) ?? [];
  }

  private mesh(place: ScenePlace, bare: boolean): Mesh | null {
    const key = JSON.stringify([bare, place.url, place.shapeUrl, place.cam]);
    const known = this.meshes.get(key);
    if (known) return known;
    const picture = this.picture(place.url);
    const shape = this.shape(place.shapeUrl);
    if (!picture || !shape) return null;
    this.renderer ??= new Renderer();
    return this.meshes.set(key, this.renderer.mesh(place, shape, picture, bare));
  }

  /** The place from a camera. false while it is not loaded yet. */
  drawMesh(ctx: CanvasRenderingContext2D, place: ScenePlace, cam: Camera, W: number, H: number, how: MeshDraw & { bare?: boolean } = {}): boolean {
    const m = this.mesh(place, !!how.bare);
    if (!m) return false;
    this.renderer!.draw(ctx, m, cam, W, H, how);
    return true;
  }

  /* everything a picture of the scene needs */
  private touch(scene: StageScene): void {
    if (scene.place) {
      this.picture(scene.place.url);
      this.shape(scene.place.shapeUrl);
    }
    for (const a of scene.cast) {
      if (a.kind !== 'Prop' || !scene.who[a.name] || !a.picture) continue;
      this.cutOuts(a.picture, a.sheet);
      for (const url of Object.values(a.views ?? {})) if (url) this.cutOuts(url);
    }
  }

  /** Waits until a scene can be drawn in full, for the pictures that go to a model. */
  async ready(scene: StageScene): Promise<void> {
    this.touch(scene);
    while (this.pending.size) await Promise.all(this.pending);
    if (scene.place && !this.picture(scene.place.url)) throw new Error('The picture of the place could not be opened.');
  }

  dispose(): void {
    this.meshes.clear();
    this.renderer?.dispose();
    this.renderer = null;
  }
}

/* all views of the page share pictures and one WebGL context */
let shared: Resources | null = null;
let users = 0;

export function retainResources(): Resources {
  users++;
  return (shared ??= new Resources());
}

/* the pictures stay for the next view; the graphics memory goes back */
export function releaseResources(): void {
  if (users > 0 && --users === 0) shared?.dispose();
}
