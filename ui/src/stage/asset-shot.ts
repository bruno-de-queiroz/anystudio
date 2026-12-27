import { tallOf } from '../lib/prompts/shared';
import { homeCam, ME, plateKey, seenAs, studioScene, type Camera, type StageFigure } from '../lib/stage';
import { cameraOf } from '../lib/prompts/asset-form';
import { asksMore, turnOf, type MakeInput, type MovedCamera, type PictureRequest, type StudioFacts } from '../lib/prompts/picture';
import type { Shot } from '../lib/prompts/drawn';
import { ASSET_FORMAT, stateById, type Id } from '../model';
import type { ViewDraft } from '../make';
import { measureSolids } from './bodies';
import { srcIn, type StageContext } from './context';
import type { createFiller, FillContext } from './fill';
import { emptyPlace, roomSeen, wholeRoom, withoutPicture, withoutView } from './panorama';
import { withMoves, withProps, sceneOf, type Moves } from './scene';

export interface AssetCamera {
  cam?: Camera;
  who?: StageFigure;
  i?: string;
  props?: Moves;
}

export interface AssetWanted {
  asset: Id;
  state: Id;
  draft: ViewDraft;
}

type Filler = ReturnType<typeof createFiller>;

export function createAssetShot(at: FillContext & { jobs?: StageContext['jobs'] }, filler: Filler, { asset, state, draft }: AssetWanted) {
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
    const from = stateById(at.project(), asset, state).state;
    if (at.jobs) await measureSolids({ ...at, jobs: at.jobs }, from).catch(() => {});
    const seen = withProps(at.project().assets, { ...from, props: withMoves(from.props, camera?.props) });
    if (!seen || camera?.i !== seen.i || !camera.cam || (!form.view && homeCam(camera.cam, seen.cam as Camera))) return undefined;
    const whole = at.jobs ? await wholeRoom({ ...at, jobs: at.jobs }, 'place', asset, state, seen) : seen;
    const room = { ...withoutView(whole, from, camera.cam), props: seen.props };
    const scene = sceneOf({ camera: camera.cam, format: ASSET_FORMAT, cast: [], room, who: undefined, geo: undefined, walls: false, src: srcIn(at.api, at.id) });
    const before = (cameraOf(from.views.find((v) => v.id === draft.id)) as AssetCamera | undefined)?.cam;
    if (before) scene.place = withoutPicture(scene.place!, before);
    const key = plateKey(scene.place!, camera.cam, ASSET_FORMAT);
    const inside = scene.place!.pano ? await roomSeen(at, scene, key, width, height) : undefined;
    if (!inside) {
      const { view, spots } = await emptyPlace(at, scene, key, width, height);
      files['@view'] = async () => view;
      files['@holes'] = async () => spots;
    }
    const stored = { look: form.look, wear: form.wear, say: from.views[0]?.say };
    return { place: scene.place!.id, room: inside, more: asksMore(form, false, stored) || !!(form.view && form.say?.trim()), made: draft.pics[0]?.i !== room.i };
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
