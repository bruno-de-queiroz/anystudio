import type { Id } from '../model';
import type { NewView } from './views';

export type JobKind = 'pic' | 'look' | 'place' | 'body' | 'solid' | 'room' | 'sharp' | 'cleared' | 'pano' | 'depth' | 'outlines' | 'pose' | 'sheet' | 'last' | 'clip';

export interface Job {
  uid: string;
  kind: JobKind;
  id?: string;
  f?: number | string;
  key?: string;
  pv?: boolean;
  on?: boolean;
  going?: boolean;
  finishing?: boolean;
  steps?: Record<string, number>;
  says?: string;
  [key: string]: unknown;
}

/** `clip` is any video of the frame, `pv` and `film` only the one of that kind. */
export type JobPart = 'picture' | 'clip' | 'pv' | 'film';

export function jobOf(jobs: Job[], frame: number, part?: JobPart, clipStart = frame): Job | undefined {
  const mine = (kinds: JobKind[]) => jobs.find((j) => kinds.includes(j.kind) && j.f === frame);
  const picture = () => mine(['sharp', 'cleared', 'pano', 'depth', 'room', 'place']) ?? mine(['pic', 'look']);
  if (part === 'picture') return picture();
  return (
    mine(['last']) ??
    (part ? undefined : picture()) ??
    jobs.find((j) => (j.pv ? j.f === frame && part !== 'film' : j.kind === 'clip' && part !== 'pv' && j.f === clipStart))
  );
}

export function makes(j: Job, asset?: Id, state?: Id): boolean {
  const put = j.put as NewView | undefined;
  return j.kind === 'sheet' && (!asset || put?.asset === asset) && (!state || put?.state === state);
}

const SHOWN = ['uid', 'kind', 'pv', 'on', 'going', 'finishing', 'says', 'auto'];

export const sameShown = (a: Job | undefined, b: Job | undefined) => a === b || (!!a && !!b && SHOWN.every((k) => a[k] === b[k]));

export function saysJob(j: Job): string {
  if (j.finishing) return 'Finishing';
  const words: Partial<Record<JobKind, string>> = {
    pic: 'Generating picture',
    look: j.auto ? 'Updating the 3D scene' : 'Looking at the picture',
    sheet: 'Making the character sheet',
    place: 'Measuring the place',
    body: 'Measuring the character',
    solid: 'Measuring the prop',
    last: 'Rebuilding the last picture',
    room: 'Finishing the place from this camera',
  };
  const what = j.says ?? words[j.kind] ?? (j.pv ? 'Making the preview' : 'Rendering clip');
  if (j.going) return what;
  return what + (j.on ? ', starting' : ', waiting');
}

const FAILED: Partial<Record<JobKind, string>> = {
  clip: 'The clip could not be made.',
  look: 'This picture could not be read.',
  place: 'The place could not be read.',
  body: 'The mannequin of this character could not be made.',
  solid: 'The shape of this prop could not be measured.',
  sharp: 'The things in this place could not be painted close up.',
  cleared: 'The props could not be taken out of the place.',
  pano: 'The whole room could not be painted.',
  room: 'The place could not be finished from this camera.',
};

export const failedText = (j: Job, why: unknown) =>
  `${FAILED[j.kind] ?? 'The picture could not be made.'} ${String(why).split('\n')[0]}`;
