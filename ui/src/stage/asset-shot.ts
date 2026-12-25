import { tallOf } from '../lib/prompts/shared';
import { emptyView, holesOf, homeCam, ME, plateKey, seenAs, studioScene, type Camera, type StageFigure } from '../lib/stage';
import { asksMore, turnOf, type MakeInput, type MovedCamera, type PictureRequest, type StudioFacts } from '../lib/prompts/picture';
import type { Shot } from '../lib/prompts/drawn';
import { ASSET_FORMAT, stateById, type Id } from '../model';
import type { ViewDraft } from '../make';
import { png, srcIn } from './context';
import type { createFiller, FillContext } from './fill';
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
    const scene = sceneOf({ camera: camera.cam, format: ASSET_FORMAT, cast: [], room, who: undefined, geo: undefined, walls: false, src: srcIn(at.api, at.id) });
    await at.resources.ready(scene);
    const name = `${plateKey(scene.place!, camera.cam, ASSET_FORMAT)}.png`;
    const seen = emptyView(scene, at.resources, width, height);
    files['@view'] = async () => at.api.upload(at.id, 'camera', await png(seen), `view-${name}`, true);
    files['@holes'] = async () => at.api.upload(at.id, 'camera', await png(holesOf(seen)), `holes-${name}`, true);
    const stored = { look: form.look, wear: form.wear, say: from.views[0]?.say };
    return { place: room.i, more: asksMore(form, false, stored), made: draft.pics[0]?.i !== room.i };
  }

  return {
    async shot(form: MakeInput, size: [number, number]): Promise<Shot> {
      if (form.t === 'Character' && (camera || (!form.view && !turnOf(form)))) return { studio: await posed(form, size) };
      const away = form.t === 'Background' && camera ? await moved(form, size) : undefined;
      return away ? { moved: away } : {};
    },
    fill: (request: PictureRequest) => filler.fill(at, undefined, request, noPlace, files),
  };
}

const noPlace = async (): Promise<string> => {
  throw new Error('This picture has no 3D place.');
};
