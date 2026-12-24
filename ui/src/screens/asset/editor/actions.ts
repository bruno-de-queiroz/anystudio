import type { GenerateValues } from '../../../components';
import {
  addAsset, addView, keepVersion, MADE, updateView, type AssetType, type MadeType, type Project,
} from '../../../model';
import type { Make, ViewDraft } from '../../../make';
import type { FilmActions } from '../../../state';
import { poseOf } from '../../../lib/poses';
import { cameraWords } from '../../../model';
import { sizeOf } from '../sizes';
import type { FloorRoom } from '../../../lib/rooms';
import { find, multiOf, planOf, type Fields, type Pic, type Target } from './draft';
import type { Pose } from './Studio';

export interface Input {
  film: FilmActions;
  project: () => Project;
  type: AssetType;
  target: Target;
  folder?: string;
  fields: Fields;
  pics: Pic[];
  camera?: Partial<Pose>;
  room?: FloorRoom;
}

const labelOf = (f: Fields, main: boolean, pose?: Partial<Pose>) =>
  f.label.trim() || (main ? '' : (f.say.trim() || (pose && poseLabel(pose)) || 'View').slice(0, 40));

const poseLabel = ({ cam, who }: Partial<Pose>): string => {
  if (who?.j) return who.say || 'My pose';
  if (who?.ps) return poseOf(who.ps).name;
  return cam ? cameraWords(cam).split(',')[0]! : '';
};

function checkName({ project, type, fields }: Input): string {
  const n = fields.n.trim();
  if (!n) return `Give the ${MADE[type as MadeType].noun} a name.`;
  return project().assets.some((a) => a.n === n) ? 'That name is already used. Choose another.' : '';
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

export function prepare(input: Input, knobs: GenerateValues): string | { target: Target; draft: ViewDraft } {
  const { type, fields, pics, project } = input;
  let { target } = input;
  const { main } = find(project(), target);
  if (!target.asset) {
    const wrong = checkName(input);
    if (wrong) return wrong;
  }
  if (!main && !fields.say.trim() && !input.camera) return 'Describe what the view shows.';
  if (!pics.length && !fields.look.trim() && !target.asset) return `Choose a picture, or describe the ${MADE[type as MadeType].noun}.`;
  if (!target.asset) target = { ...target, ...create(input) };
  else target = { ...target, state: find(project(), target).state!.id };
  const draft: ViewDraft = {
    ...(target.view && { id: target.view }),
    n: labelOf(fields, main, input.camera),
    say: fields.say.trim() || undefined,
    multi: multiOf(knobs.layout),
    forms: fields.forms.trim() || undefined,
    pics,
    knobs,
    camera: input.camera,
    room: planOf(pics) && input.room,
  };
  return { target, draft };
}

export async function generate(make: Make, project: () => Project, target: Target, draft: ViewDraft): Promise<Target> {
  const ids = () => find(project(), target).state?.views.map((v) => v.id) ?? [];
  const before = ids();
  await make.view(target.asset!, target.state!, draft);
  return { ...target, view: target.view ?? ids().find((id) => !before.includes(id)) };
}

export function save(input: Input): string | { asset: string } {
  const { type, fields, pics, target, project, film } = input;
  const { state, view, main } = find(project(), target);
  const single = pics.length === 1 && !planOf(pics) ? pics[0]!.i : undefined;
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
  const asset = target.asset;
  if (view) {
    const i = single && single !== view.i && single !== state!.views[0]!.i ? single : undefined;
    film.change('Edit view', (p) => updateView(i ? keepVersion(p, asset, state!.id) : p, asset, state!.id, view.id, { n, say, ...(i && { i, made: undefined }) }));
  } else {
    if (!single || state!.views.some((v) => v.i === single)) return 'Make the view first, or take out the reference and choose a picture you have.';
    film.change('Add view', (p) => addView(p, asset, state!.id, { n, i: single, ...(say && { say }) }).project);
  }
  return { asset };
}
