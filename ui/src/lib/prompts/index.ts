import type { ViewDraft } from '../../make';
import { clipPrompts } from '../../make/clips';
import type { Film, Prompts } from '../../make/tools';
import type { GenerateValues } from '../../components/organisms';
import type { Id, Project } from '../../model';
import { assetFilm, draftsOf, facesFor, fileOfView, formOf, freshPics } from './asset-form';
import type { Draw } from './drawn';
import { assetRequest, frameAsk, frameInput, frameRequest, pictureSignature, type FrameInput, type Model, type PictureRequest } from './picture';
import { realPlace } from './picture/figures';
import { pictureSettings } from './settings';

export * from './drawn';
export * from './settings';

const frameOf = (p: Project, id: number) => p.frames.find((f) => f.id === id)!;

const inputOf = (p: Project, frame: number, knobs: GenerateValues): FrameInput => ({
  ...frameInput(p, frame),
  model: knobs.model as Model,
  noFaces: !knobs.faces,
});

const chosen = (request: PictureRequest, knobs: GenerateValues): PictureRequest => ({
  ...request,
  control: knobs.control,
  loras: knobs.loras[request.model] ?? [],
});

export function createPrompts({ drawn }: { drawn: Draw }): Prompts {
  async function picture(film: Film, frame: number, knobs: GenerateValues) {
    const got = await drawn(film, { frame, knobs });
    const p = got.project ?? film.project;
    const at = frameOf(p, frame);
    const format = (p.film as { format?: string }).format ?? '16:9';
    const real = !!realPlace(p, at);
    if (real && !got.scene) throw new Error('The 3D scene of this frame could not be measured.');
    const stage = real ? { facts: got.scene!, models: got.models ?? [] } : undefined;
    const request = frameRequest(inputOf(p, frame, knobs), { format, seed: knobs.seed, megapixels: knobs.mp }, stage);
    return {
      body: await got.fill(chosen(request, knobs)),
      sig: String(pictureSignature(p, frame, knobs.model as Model)),
      fmt: format,
      seed: knobs.seed,
      keep: real || (!at.free && !!(at.geo || (at.figs as unknown[] | undefined)?.length)),
    };
  }

  async function view(film: Film, asset: Id, state: Id, draft: ViewDraft) {
    const p = film.project;
    draft.pics = freshPics(p, asset, state, draft);
    const form = formOf(p, asset, state, draft);
    const got = await drawn(film, { asset, state, draft });
    const { request } = assetRequest(form, assetFilm(p, got.models), { seed: draft.knobs.seed });
    const body = await got.fill(chosen({ ...request, faces: facesFor(p, asset, state, form, draft.knobs) }, draft.knobs));
    return { body, ...fileOfView(p, asset, state, draft) };
  }

  return {
    ...clipPrompts,
    picture,
    view,
    views: draftsOf,
    words(project, what) {
      if ('frame' in what) return frameAsk(inputOf(project, what.frame, pictureSettings(project)));
      const form = formOf(project, what.asset, what.state, what.draft);
      return assetRequest(form, assetFilm(project), { seed: what.draft.knobs.seed }).request.prompt;
    },
  };
}
