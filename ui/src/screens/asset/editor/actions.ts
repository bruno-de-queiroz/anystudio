import type { GenerateValues } from '../../../components';
import {
  addAsset, addView, keepVersion, MADE, renameAsset, updateAsset, updateState, updateView, type AssetType, type MadeType, type Project,
} from '../../../model';
import type { Make, ViewDraft } from '../../../make';
import type { FilmActions } from '../../../state';
import { poseOf } from '../../../lib/poses';
import { cameraWords } from '../../../model';
import { cameraOf } from '../../../lib/prompts/asset-form';
import { withMoves } from '../../../stage';
import { sizeOf } from '../sizes';
import { find, multiOf, type Fields, type Pic, type Target } from './draft';
import type { Pose } from './Studio';

export interface Input {
  film: FilmActions;
  project: () => Project;
  type: AssetType;
  target: Target;
  fresh: boolean;
  folder?: string;
  fields: Fields;
  pics: Pic[];
  camera?: Partial<Pose>;
}

const labelOf = (f: Fields, main: boolean, pose?: Partial<Pose>) =>
  f.label.trim() || (main ? '' : (f.say.trim() || (pose && poseLabel(pose)) || 'View').slice(0, 40));

const poseLabel = ({ cam, who }: Partial<Pose>): string => {
  if (who?.j) return who.say || 'My pose';
  if (who?.ps) return poseOf(who.ps).name;
  return cam ? cameraWords(cam).split(',')[0]! : '';
};

function checkName({ project, type, target, fields }: Input): string {
  const n = fields.n.trim();
  if (!n) return `Give the ${MADE[type as MadeType].noun} a name.`;
  return project().assets.some((a) => a.n === n && a.id !== target.asset) ? 'That name is already used. Choose another.' : '';
}

function create({ film, type, folder, fields }: Input, views: Parameters<typeof addAsset>[2] = []): Required<Pick<Target, 'asset' | 'state'>> {
  let made = { asset: '', state: '' };
  film.change('Add asset', (p) => {
    const extra = folder ? { cat: type, dir: folder } : {};
    const out = addAsset(
      p,
      { t: type, n: fields.n, ...extra, look: fields.look.trim() || undefined, how: fields.how.trim() || undefined, ...sizeOf(type, fields.size) },
      views,
      { wear: fields.wear.trim() || undefined },
    );
    made = { asset: out.id, state: out.project.assets.find((a) => a.id === out.id)!.states[0]!.id };
    return out.project;
  });
  return made;
}

function keepFields({ film, type, target, fields }: Input): void {
  const { asset, state } = target;
  film.change('Edit asset', (p) => {
    const named = p.assets.find((a) => a.id === asset)!.n === fields.n.trim() ? p : renameAsset(p, asset!, fields.n);
    const next = updateAsset(named, asset!, { look: fields.look.trim() || undefined, how: fields.how.trim() || undefined, ...sizeOf(type, fields.size) });
    return updateState(next, asset!, find(p, { asset, state }).state!.id, { wear: fields.wear.trim() || undefined });
  });
}

export function prepare(input: Input, knobs: GenerateValues): string | { target: Target; draft: ViewDraft } {
  const { type, fields, pics, project } = input;
  let { target } = input;
  const { main } = find(project(), target);
  if (input.fresh) {
    const wrong = checkName(input);
    if (wrong) return wrong;
  }
  if (type === 'Background' && !main && !target.view && !input.camera) return 'Turn the camera to where this view looks. The text then says what to add there.';
  if (!main && !fields.say.trim() && !input.camera) return 'Describe what the view shows.';
  if (!pics.length && !fields.look.trim() && !target.asset) return `Choose a picture, or describe the ${MADE[type as MadeType].noun}.`;
  if (!target.asset) target = { ...target, ...create(input) };
  else {
    if (input.fresh) keepFields(input);
    target = { ...target, state: find(project(), target).state!.id };
  }
  const draft: ViewDraft = {
    ...(target.view && { id: target.view }),
    n: labelOf(fields, main, input.camera),
    say: fields.say.trim() || undefined,
    multi: multiOf(knobs.layout),
    forms: fields.forms.trim() || undefined,
    pics,
    knobs,
    camera: input.camera,
  };
  return { target, draft };
}

export async function generate(make: Make, project: () => Project, target: Target, draft: ViewDraft): Promise<Target> {
  const ids = () => find(project(), target).state?.views.map((v) => v.id) ?? [];
  const before = ids();
  await make.view(target.asset!, target.state!, draft);
  return { ...target, view: target.view ?? ids().find((id) => !before.includes(id)) };
}

/** The props of a scenario go to where a view that was made shows them. */
export function keepMoves(p: Project, asset: string, state: string, view: string): Project {
  const { state: at, view: found } = find(p, { asset, state, view });
  const { props, ...camera } = (cameraOf(found) ?? {}) as Partial<Pose>;
  if (!props) return p;
  return updateState(updateView(p, asset, state, view, { made: { ...found!.made, camera } }), asset, state, { props: withMoves(at!.props, props) });
}

export function save(input: Input): string | { asset: string } {
  const { type, fields, pics, target, project, film } = input;
  const { state, view, main } = find(project(), target);
  const chosen = pics.length === 1 ? pics[0]!.i : undefined;
  const single = view?.made?.pics?.some((p) => p.i === chosen) ? undefined : chosen; // what it was made from is not its picture
  const n = labelOf(fields, main);
  const say = fields.say.trim() || undefined;
  const noun = MADE[type as MadeType].noun;

  if (!target.asset) {
    const wrong = checkName(input);
    if (wrong) return wrong;
    if (!single || (type === 'Character' && !fields.sheet))
      return type === 'Character' ? 'Make the character sheet first, or mark your picture as one.' : `Make the ${noun} first${pics.length ? '' : ', or choose a picture'}.`;
    const multi = type === 'Character' ? ('body' as const) : undefined;
    return { asset: create(input, [{ n: '', i: single, ...(multi && { multi }), ...(say && { say }) }]).asset };
  }
  if (input.fresh) {
    const wrong = checkName(input);
    if (wrong) return wrong;
    keepFields(input);
  }
  const asset = target.asset;
  const { props } = (cameraOf(view) ?? {}) as Partial<Pose>;
  if (type === 'Background' && JSON.stringify(input.camera?.props) !== JSON.stringify(props)) return 'Generate the view again, so that its picture shows the props where you put them.';
  if (view) {
    const i = single && single !== view.i && single !== state!.views[0]!.i ? single : undefined;
    film.change('Edit view', (p) => {
      const next = updateView(i ? keepVersion(p, asset, state!.id) : p, asset, state!.id, view.id, { n, say, ...(i && { i, made: undefined }) });
      return i ? next : keepMoves(next, asset, state!.id, view.id);
    });
  } else {
    if (!single || state!.views.some((v) => v.i === single)) return 'Make the view first, or take out the reference and choose a picture you have.';
    film.change('Add view', (p) => addView(p, asset, state!.id, { n, i: single, ...(say && { say }) }).project);
  }
  return { asset };
}
