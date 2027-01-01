import { Cache } from './cache';
import { context2d, layer, newCanvas } from './canvas';
import { cutOuts } from './cutouts';
import { lensOf, type Vec3 } from '../poses';
import { FIGURE_COLOURS } from './colours';
import { relit } from './light';
import { clayOf, poseMannequin, readMannequin, type Mannequin } from './mannequin';
import { closedRoom } from './panorama';
import { Renderer, type Mesh, type MeshDraw } from './gl';
import { partOf, type Card, type Placed } from './roomProps';
import { decodeShape, type Shape } from './shape';
import { lensAt, outlines, sidesTo, surfaceOf, type Solid, type SolidSide } from './solid';
import { intoRoom, onWall, windowsIn } from './walls';
import type { Camera, PlacedView, ScenePlace, StageFigure, StageScene } from './types';

type Slot<T> = T | null | false;

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function loadPixels(url: string): Promise<ImageData> {
  const m = await loadImage(url);
  const g = context2d(newCanvas(m.naturalWidth, m.naturalHeight), { willReadFrequently: true });
  g.drawImage(m, 0, 0);
  return g.getImageData(0, 0, m.naturalWidth, m.naturalHeight);
}

async function loadShape(url: string): Promise<Shape> {
  const { data, width, height } = await loadPixels(url);
  return decodeShape(data, width / 3, height);
}

async function loadMannequin(url: string): Promise<Mannequin> {
  const { data } = await loadPixels(url);
  const bytes = new Uint8Array((data.length / 4) * 3);
  for (let i = 0; i < data.length / 4; i++) for (let c = 0; c < 3; c++) bytes[i * 3 + c] = data[i * 4 + c]!;
  return readMannequin(bytes.buffer);
}

export class Resources {
  private readonly pictures = new Cache<{ value: Slot<HTMLImageElement> }>(32);
  private readonly shapes = new Cache<{ value: Slot<Shape> }>(8);
  private readonly photos = new Cache<HTMLCanvasElement>(4);
  private readonly cuts = new Cache<{ value: Slot<HTMLCanvasElement[]> }>(64);
  private readonly bodies = new Cache<{ value: Slot<Mannequin> }>(32);
  private renderer: Renderer | null = null;
  private readonly posed = new Cache<Mesh>(12, (m) => this.renderer?.free(m));
  private readonly meshes = new Cache<Mesh>(8, (m) => this.renderer?.free(m));
  private readonly solids = new Cache<{ value: Slot<ImageData> }>(32);
  private readonly sides = new Cache<Mesh>(48, (m) => this.renderer?.free(m));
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

  /* false while its two pictures are loading */
  hasSolid({ shape, look }: Solid): boolean {
    const [there, seen] = [this.later(this.solids, shape, () => loadPixels(shape)), this.picture(look)]; // both start to load
    return !!there && !!seen;
  }

  /** A prop from any side, in perspective, in twice the size of the picture for clean borders. at: the middle of its foot. depth: how far it is and not how it looks. */
  drawSolid(ctx: CanvasRenderingContext2D, solid: Solid, at: Vec3, turned: number, tall: number, cam: Camera, W: number, H: number, depth?: MeshDraw['depth']): void {
    if (!this.hasSolid(solid)) return;
    const look = this.picture(solid.look)!;
    const lens = lensAt(lensOf(cam, W * 2, H * 2), at, turned, tall, solid.by);
    const sides = this.sidesOf(solid, lens.eye);
    this.renderer!.drawSides(ctx, sides, lens, tall, W * 2, H * 2, look.naturalWidth / look.naturalHeight, outlines(sidesTo(solid.sides, lens.eye)[0]!, lens.eye), depth);
  }

  private sidesOf(solid: Solid, eye: Vec3): Mesh[] {
    const [pixels, look] = [this.solids.get(solid.shape)!.value as ImageData, this.picture(solid.look)!];
    const rows = Math.max(...solid.sides.map((s) => s.row)) + 1;
    this.renderer ??= new Renderer();
    return sidesTo(solid.sides, eye).map((side: SolidSide) => {
      const key = `${solid.shape} ${side.row} ${!!side.mirrored}`;
      return this.sides.get(key) ?? this.sides.set(key, this.renderer!.solid(surfaceOf(pixels, rows, side), look));
    });
  }

  cutOuts(url: string, row = false): HTMLCanvasElement[] | null {
    return this.later(this.cuts, `${row ? 'row ' : ''}${url}`, async () => cutOuts(await loadImage(url), row)) || null;
  }

  async cutOutsLoaded(url: string, row = false): Promise<HTMLCanvasElement[]> {
    this.cutOuts(url, row);
    while (this.pending.size) await Promise.all(this.pending);
    return this.cutOuts(url, row) ?? [];
  }

  /* a picture of a closed room in the light that its panorama has there, so that it has no border in it */
  private inLight(place: ScenePlace, picture: HTMLImageElement, cam: Camera): HTMLCanvasElement {
    const [light, g] = layer(picture.naturalWidth / 4, picture.naturalHeight / 4);
    this.drawWalls(g, place, cam, light.width, light.height);
    return relit(picture, light);
  }

  /** The picture of a view, as it is in the panorama of its room. */
  viewPhoto(place: ScenePlace, view: PlacedView): HTMLCanvasElement | null {
    const picture = this.picture(view.url);
    if (!picture || !this.picture(place.panoUrl!)) return null;
    const key = `${view.url} ${place.panoUrl}`;
    return this.photos.get(key) ?? this.photos.set(key, this.inLight(place, picture, view.cam));
  }

  /** The picture of a place, as it is in its panorama. */
  photo(place: ScenePlace): HTMLImageElement | HTMLCanvasElement | null {
    const picture = this.picture(place.url);
    if (!picture || !place.panoUrl || !closedRoom(place.geo) || !this.picture(place.panoUrl)) return picture;
    const key = `${place.url} ${place.panoUrl}`;
    return this.photos.get(key) ?? this.photos.set(key, this.inLight(place, picture, place.cam));
  }

  private mesh(place: ScenePlace, bare: boolean, gone: Placed[] = [], walls = true, depth = false): Mesh | null {
    const key = JSON.stringify([gone, walls, depth, bare, place.url, place.shapeUrl, place.cam, !!place.panoUrl && !!this.picture(place.panoUrl) && place.panoUrl]);
    const known = this.meshes.get(key);
    if (known) return known;
    const picture = this.photo(place);
    const shape = this.shape(place.shapeUrl);
    if (!picture || !shape) return null;
    this.renderer ??= new Renderer();
    const things = partOf(gone, walls ? place.geo.box : undefined);
    const lost = walls || !closedRoom(place.geo) ? things : (p: Vec3) => things(p) || onWall(place.geo.box!, p); // a wall is not before anything in its room
    const windows = depth && closedRoom(place.geo) ? windowsIn(place.geo.box!, { cam: place.cam, walls: [null, null, null, null] }, shape) : [];
    const left = gone.length || !walls || depth ? { ...shape, P: shape.P.map((p, i) => (windows[i] || (p && lost(p)) ? null : p)) } : shape;
    return this.meshes.set(key, this.renderer.mesh(place.cam, left, picture, bare));
  }

  drawMesh(ctx: CanvasRenderingContext2D, place: ScenePlace, cam: Camera, W: number, H: number, how: MeshDraw & { bare?: boolean; gone?: Placed[]; free?: boolean } = {}): boolean {
    const m = this.mesh(place, !!how.bare, how.gone, how.before === undefined && !how.free, !!how.depth);
    if (!m) return false;
    this.renderer!.draw(ctx, m, cam, W, H, how);
    return true;
  }

  /* a view of the room in its own shape and in the light of the panorama, set into the room. What is stretched too far is left out */
  drawView(ctx: CanvasRenderingContext2D, place: ScenePlace, view: PlacedView, cam: Camera, W: number, H: number, how: MeshDraw & { free?: boolean } = {}): boolean {
    const [picture, shape] = [this.viewPhoto(place, view), this.shape(view.shapeUrl)];
    if (!picture || !shape) return false;
    const key = JSON.stringify([view, place.geo.box, place.panoUrl, !!how.depth, !!how.free]);
    this.renderer ??= new Renderer();
    let m = this.meshes.get(key);
    if (!m) {
      const inside = intoRoom(place.geo.box!, view);
      const windows = how.depth && windowsIn(place.geo.box!, view, shape);
      m = this.meshes.set(key, this.renderer.mesh(view.cam, { ...shape, P: shape.P.map((p, i) => (windows?.[i] || (p && how.free && onWall(place.geo.box!, inside(p))) ? null : p && inside(p))) }, picture, false));
    }
    this.renderer.draw(ctx, m, cam, W, H, { over: true, clean: picture.width / picture.height, ...how });
    return true;
  }

  /** The windows of a closed room as black holes, for a picture of the depth: on the wall the sky would be as near as the wall. */
  drawWindows(ctx: CanvasRenderingContext2D, place: ScenePlace, cam: Camera, W: number, H: number): void {
    const photo = { url: place.url, shapeUrl: place.shapeUrl, cam: place.cam, walls: [null, null, null, null] };
    for (const view of [photo, ...(place.views ?? [])]) {
      const [picture, shape] = [this.picture(view.url), this.shape(view.shapeUrl)];
      if (!picture || !shape) continue;
      const key = JSON.stringify(['windows', view, place.geo.box]);
      this.renderer ??= new Renderer();
      const m = this.meshes.get(key) ?? this.meshes.set(key, this.renderer.mesh(view.cam, { ...shape, P: windowsIn(place.geo.box!, view, shape) }, picture, false));
      this.renderer.draw(ctx, m, cam, W, H, { over: true, depth: [1e-3, 2e-3] });
    }
  }

  /* the walls, the floor and the ceiling of a closed room with its panorama on them */
  drawWalls(ctx: CanvasRenderingContext2D, place: ScenePlace, cam: Camera, W: number, H: number, how: MeshDraw = {}): void {
    const picture = place.panoUrl && this.picture(place.panoUrl);
    if (picture) this.onWalls(ctx, place, place.panoUrl!, picture, cam, W, H, { ...(place.geo.box?.ball && { around: lensOf(place.cam, 16, 9) }), ...how });
  }

  private onWalls(ctx: CanvasRenderingContext2D, place: ScenePlace, name: string, picture: HTMLImageElement | HTMLCanvasElement, cam: Camera, W: number, H: number, how: MeshDraw): void {
    if (!closedRoom(place.geo)) return;
    const m = this.wallsOf(place, name, picture);
    this.renderer!.draw(ctx, m, cam, W, H, { over: true, inside: true, ...how });
  }

  private wallsOf(place: ScenePlace, name: string, picture: HTMLImageElement | HTMLCanvasElement): Mesh {
    const key = JSON.stringify([name, place.geo.box]);
    this.renderer ??= new Renderer();
    return this.meshes.get(key) ?? this.meshes.set(key, this.renderer.walls(place.geo.box!, picture));
  }

  /* false when the character has no body of its own, or it is still loading. room: what of it can be in front of the person */
  drawPerson(ctx: CanvasRenderingContext2D, url: string | undefined, p: StageFigure, order: number, cam: Camera, W: number, H: number, room?: { place: ScenePlace; cards: Card[] }): boolean {
    const body = url && p.b && this.later(this.bodies, url, () => loadMannequin(url));
    if (!body) return false;
    const lens = lensOf(cam, W, H);
    const key = JSON.stringify([url, order, p, lens.forward]);
    let mesh = this.posed.get(key);
    if (!mesh) {
      this.renderer ??= new Renderer();
      const points = poseMannequin(body, p);
      const light = clayOf(points, body.index, lens.right, lens.up, lens.forward);
      mesh = this.posed.set(key, this.renderer.body(points, light, body.index, FIGURE_COLOURS[order % FIGURE_COLOURS.length]![1]));
    }
    if (!room) this.renderer!.draw(ctx, mesh, cam, W, H, { over: true });
    else {
      const things = room.cards.filter(({ prop }) => !prop.solid!.flat).map(({ prop, foot }) => {
        const own = lensAt(lens, foot, prop.t, prop.h, prop.solid!.by);
        return { sides: this.sidesOf(prop.solid!, own.eye), lens: own, tall: prop.h };
      });
      const { place } = room;
      const walls = place.geo.box?.loop ? [{ sides: [this.wallsOf(place, place.panoUrl!, this.picture(place.panoUrl!)!)], lens, tall: 1, inside: true }] : []; // in a box, no wall is in front of anybody
      this.renderer!.drawBehind(ctx, mesh, cam, W, H, [...things, ...walls]);
    }
    return true;
  }

  private touch(scene: StageScene): void {
    if (scene.place) {
      this.picture(scene.place.url);
      this.shape(scene.place.shapeUrl);
      if (scene.place.panoUrl) this.picture(scene.place.panoUrl);
      for (const view of scene.place.views ?? []) {
        this.picture(view.url);
        this.shape(view.shapeUrl);
      }
      for (const { solid } of scene.place.props ?? []) if (solid) this.hasSolid(solid);
    }
    for (const a of scene.cast) {
      if (a.body && scene.who[a.name]) this.later(this.bodies, a.body, () => loadMannequin(a.body!));
      if (a.kind !== 'Prop' || !scene.who[a.name] || !a.picture) continue;
      this.cutOuts(a.picture, a.sheet);
      for (const url of Object.values(a.views ?? {})) if (url) this.cutOuts(url);
    }
  }

  async ready(scene: StageScene, more: string[] = []): Promise<void> {
    this.touch(scene);
    for (const url of more) this.picture(url);
    while (this.pending.size) await Promise.all(this.pending);
    if (scene.place && !this.picture(scene.place.url)) throw new Error('The picture of the place could not be opened.');
  }

  dispose(): void {
    this.meshes.clear();
    this.sides.clear();
    this.posed.clear();
    this.renderer?.dispose();
    this.renderer = null;
  }
}

let shared: Resources | null = null;
let users = 0;

export function retainResources(): Resources {
  users++;
  return (shared ??= new Resources());
}

export function releaseResources(): void {
  if (users > 0 && --users === 0) shared?.dispose();
}
