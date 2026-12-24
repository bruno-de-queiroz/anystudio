import { hash } from '../lib/stage/hash';
import { tallOf } from '../lib/prompts/shared';
import { emptyView, homeCam, ME, plateKey, seenAs, studioScene, type Camera, type StageFigure } from '../lib/stage';
import { asksMore, turnOf, type MakeInput, type MovedCamera, type PictureRequest, type FurnitureFacts, type StudioFacts } from '../lib/prompts/picture';
import type { Shot } from '../lib/prompts/drawn';
import { formatSize, stateById, type Id } from '../model';
import type { ViewDraft } from '../make';
import { png, srcIn } from './context';
import type { createFiller, FillContext } from './fill';
import { blockView, furnitureOf, loadPlan, startRoom } from './plan';
import { roomOf, sceneOf } from './scene';

export interface AssetCamera {
  cam?: Camera;
  who?: StageFigure;
  i?: string;
}

export interface AssetWanted {
  asset: Id;
  state: Id;
  draft: ViewDraft;
}

type Filler = ReturnType<typeof createFiller>;

export function createAssetShot(at: FillContext, filler: Filler, { asset, state, draft }: AssetWanted) {
  const files: Record<string, () => Promise<string>> = {};
  const camera = draft.camera as AssetCamera | undefined;

  async function posed(form: MakeInput, [width, height]: [number, number]): Promise<StudioFacts> {
    const mode = turnOf(form);
    const tall = form.cm ? form.cm / 100 : tallOf({ t: form.t, look: form.look, wear: form.wear });
    const made = camera?.cam && camera.who ? { cam: camera.cam, who: camera.who } : undefined;
    const scene = studioScene({ height: tall, made, view: form.view && form.vn, faces: mode === 'face' });
    const { file, rows } = await filler.studio(at, scene, mode, width, height);
    files['@pose'] = async () => file;
    const who = scene.who[ME]!;
    const seen = seenAs(scene.camera, who);
    return { turnDeg: seen.angle, looks: seen.left ? 'left' : 'right', heightM: tall, sits: who.ps === 'sit' && !who.j, rows };
  }

  async function moved(form: MakeInput, [width, height]: [number, number]): Promise<MovedCamera | undefined> {
    const project = at.project();
    const from = stateById(project, asset, state).state;
    const room = roomOf(from);
    if (!room || camera?.i !== room.i || !camera.cam || homeCam(camera.cam, room.cam as Camera)) return undefined;
    const format = (project.film as { format?: string }).format;
    const scene = sceneOf({ camera: camera.cam, format, cast: [], room, who: undefined, geo: undefined, walls: false, src: srcIn(at.api, at.id) });
    await at.resources.ready(scene);
    const name = `view-${plateKey(scene.place!, camera.cam, String(format))}.png`;
    files['@view'] = async () => at.api.upload(at.id, 'camera', await png(emptyView(scene, at.resources, width, height)), name, true);
    const stored = { look: form.look, wear: form.wear, say: from.views[0]?.say };
    return { place: room.i, more: asksMore(form, false, stored), made: draft.pics[0]?.i !== room.i };
  }

  async function onPlan(plan: string): Promise<FurnitureFacts[]> {
    const loaded = await loadPlan(at.api.fileSrc(at.id, plan), draft.room?.m);
    const room = draft.room ?? startRoom(loaded.plan);
    draft.room = room;
    const [width, height] = formatSize((at.project().film as { format?: string }).format);
    const { canvas, seen } = blockView(loaded.plan, room, width, height);
    const name = `rooms-${hash(JSON.stringify([plan, room, width, height]))}.png`;
    files['@plan'] = async () => at.api.upload(at.id, 'camera', await png(canvas), name, true);
    return furnitureOf(room, seen);
  }

  async function background(form: MakeInput, size: [number, number]): Promise<Shot> {
    const away = camera ? await moved(form, size) : undefined;
    if (away) return { moved: away };
    const plan = form.pics.find((p) => p.as === 'plan');
    return plan ? { furniture: await onPlan(plan.i) } : {};
  }

  return {
    async shot(form: MakeInput, size: [number, number]): Promise<Shot> {
      if (form.t === 'Character' && (camera || (!form.view && !turnOf(form)))) return { studio: await posed(form, size) };
      return form.t === 'Background' ? background(form, size) : {};
    },
    fill: (request: PictureRequest) => filler.fill(at, undefined, request, noPlace, files),
  };
}

const noPlace = async (): Promise<string> => {
  throw new Error('This picture has no 3D place.');
};
