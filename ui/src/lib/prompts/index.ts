import { pictureGraph } from '../../api';
import type { ViewDraft } from '../../make';
import { clipPrompts } from '../../make/clips';
import type { Film, Prompts } from '../../make/tools';
import type { GenerateValues } from '../../components/organisms';
import { frameById, type Frame, type Id, type Project } from '../../model';
import { assetFilm, draftsOf, facesFor, fileOfView, formOf, freshPics } from './asset-form';
import type { Draw, Drawn } from './drawn';
import { assetModel, assetRequest, assetSize, frameAsk, frameInput, framePictures, frameRequest, pictureSignature, type FrameInput, type Model, type PictureRequest } from './picture';
import { realPlace } from './picture/figures';
import { pictureSettings } from './settings';

export * from './drawn';
export * from './settings';

const frameOf = (p: Project, id: number) => frameById(p, id)!;

const inputOf = (p: Project, frame: number, knobs: GenerateValues): FrameInput => ({
  ...frameInput(p, frame),
  model: knobs.model as Model,
  noFaces: !knobs.faces,
});

const chosen = (request: PictureRequest, knobs: GenerateValues): PictureRequest => ({
  ...request,
  control: request.spots ? request.control : knobs.control, // what is painted over sets its own
  loras: knobs.loras[request.model] ?? [],
});

function stageOf(p: Project, frame: Frame, got: Drawn) {
  if (!realPlace(p, frame)) return undefined;
  if (!got.scene) throw new Error('The 3D scene of this frame could not be measured.');
  return { facts: got.scene, models: got.models ?? [] };
}

async function emptyPlace(film: Film, body: PictureRequest): Promise<string> {
  if (!film.work) throw new Error('This place cannot be painted from here.');
  const spec = { kind: 'room' as const, f: 'place', key: String(body.view), says: 'Finishing the place from this camera' };
  const file = await film.work.jobs.start(spec, () => pictureGraph(film.id, body));
  if (typeof file !== 'string') throw new Error('The place was not painted.');
  return file;
}

export function createPrompts({ drawn }: { drawn: Draw }): Prompts {
  async function picture(film: Film, frame: number, asked: GenerateValues) {
    const got = await drawn(film, { frame, knobs: asked });
    const knobs = { ...asked, model: got.model ?? asked.model };
    const p = got.project ?? film.project;
    const at = frameOf(p, frame);
    const format = (p.film as { format?: string }).format ?? '16:9';
    const stage = stageOf(p, at, got);
    const input = inputOf(p, frame, knobs);
    const request = frameRequest(input, { format, seed: knobs.seed, megapixels: knobs.mp }, stage);
    return {
      body: await got.fill(chosen(request, knobs)),
      sig: String(pictureSignature(p, frame, knobs.model as Model)),
      fmt: format,
      used: framePictures(input, stage),
      seed: knobs.seed,
      keep: !!stage || !!(at.geo || (at.figs as unknown[] | undefined)?.length),
    };
  }

  async function received(film: Film, frame: number) {
    const p = film.project;
    const knobs = pictureSettings(p, frame);
    return frameAsk(inputOf(p, frame, knobs), stageOf(p, frameOf(p, frame), await drawn(film, { frame, knobs, read: true })));
  }

  async function view(film: Film, asset: Id, state: Id, draft: ViewDraft) {
    const p = film.project;
    draft.pics = freshPics(p, asset, state, draft);
    const form = formOf(p, asset, state, draft);
    const got = await drawn(film, { asset, state, draft });
    const about = assetFilm(p, asset, got.models);
    const shot = await got.shot?.(form, assetSize(form, assetModel(form, about), about));
    const { first, request } = assetRequest(form, about, { seed: draft.knobs.seed, ...shot });
    const plate = first && first !== request ? await emptyPlace(film, await got.fill(chosen(first, draft.knobs))) : undefined;
    const images = request.images.map((i) => (i === '@plate' && plate ? plate : i));
    const body = await got.fill(chosen({ ...request, images, faces: facesFor(p, asset, state, form, draft.knobs) }, draft.knobs));
    return { body, ...fileOfView(p, asset, state, draft), ...(form.t === 'Prop' && !form.view && { made: { sheet: true } }) };
  }

  return {
    ...clipPrompts,
    picture,
    view,
    received,
    views: draftsOf,
  };
}
