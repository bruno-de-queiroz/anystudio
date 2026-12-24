/*
 * The real Prompts of make/tools.ts: it reads the project, asks the picture and clip texts for a
 * request, and has the stage draw what a request names. Nothing here draws.
 */
import type { ViewDraft } from '../../make';
import type { Film, Prompts } from '../../make/tools';
import type { GenerateValues } from '../../components/organisms';
import type { Id, Project } from '../../model';
import { assetFilm, draftsOf, facesFor, fileOfView, formOf, freshPics } from './asset-form';
import { filled, type Draw } from './drawn';
import { assetRequest, frameAsk, frameInput, frameRequest, type FrameInput, type Model, type PictureRequest } from './picture';
import { realPlace } from './picture/figures';
import { pictureSettings } from './settings';
import { filmRequest, finalRequest, planOf, previewRequest, signatureOf } from './video';

export * from './drawn';
export * from './settings';
export { signatureOf };

const frameOf = (p: Project, id: number) => p.frames.find((f) => f.id === id)!;

/** The frame's input with the panel's choices in place of the film's. */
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
    const p = film.project;
    const at = frameOf(p, frame);
    const format = (p.film as { format?: string }).format ?? '16:9';
    const real = !!realPlace(p, at);
    const got = await drawn(film, { frame, knobs });
    if (real && !got.scene) throw new Error('The 3D scene of this frame could not be measured.');
    const stage = real ? { facts: got.scene!, models: got.models ?? [] } : undefined;
    const request = frameRequest(inputOf(p, frame, knobs), { format, seed: knobs.seed, megapixels: knobs.mp }, stage);
    return {
      body: await filled(chosen(request, knobs), got.file),
      sig: String(signatureOf({ ...p, film: { ...p.film, pm: knobs.model } }, at)),
      fmt: format,
      seed: knobs.seed,
      /* painted over the figures, so the 3D scene already fits */
      keep: real || (!at.free && !!(at.geo || (at.figs as unknown[] | undefined)?.length)),
    };
  }

  async function view(film: Film, asset: Id, state: Id, draft: ViewDraft) {
    const p = film.project;
    /* the caller notes these on the view it keeps, so they are changed in place */
    draft.pics = freshPics(p, asset, state, draft);
    const form = formOf(p, asset, state, draft);
    const got = await drawn(film, { asset, state, draft });
    const { first, request } = assetRequest(form, assetFilm(p, got.models), {
      seed: draft.knobs.seed,
      studio: got.studio,
      moved: got.moved,
      furniture: got.furniture,
    });
    const faces = facesFor(p, asset, state, form, draft.knobs);
    const before = first && first !== request ? await filled(chosen(first, draft.knobs), got.file) : undefined;
    const body = await filled(chosen({ ...request, faces }, draft.knobs), got.file, before);
    return { body, ...fileOfView(p, asset, state, draft) };
  }

  return {
    picture,
    view,
    views: draftsOf,
    preview: (film, frame) => previewRequest(film.project, frame),
    clip: (film, frame, knobs) => finalRequest(film.project, frame, knobs),
    film: filmRequest,
    plan: planOf,
    words(project, what) {
      if ('frame' in what) return frameAsk(inputOf(project, what.frame, pictureSettings(project)));
      const form = formOf(project, what.asset, what.state, what.draft);
      return assetRequest(form, assetFilm(project), { seed: what.draft.knobs.seed }).request.prompt;
    },
  };
}

/** Until the stage draws: everything that needs no drawing works, the rest says so. */
export const prompts: Prompts = createPrompts({
  drawn: async () => ({
    file: async (name) => {
      throw new Error(`Nothing can draw ${name} yet`);
    },
  }),
});
