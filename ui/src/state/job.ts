/** What a job is, and how the app speaks of it. */
export type JobKind = 'pic' | 'look' | 'place' | 'room' | 'where' | 'pose' | 'sheet' | 'last' | 'clip';

export interface Job {
  /** Ours, from before the prompt has an id. */
  uid: string;
  kind: JobKind;
  /** The prompt id, once it is queued. */
  id?: string;
  /** The frame id. Named as in the stored jobs of the old app. */
  f?: number | string;
  key?: string;
  pv?: boolean;
  /** ComfyUI runs it. */
  on?: boolean;
  finishing?: boolean;
  /** The number of sampler parts. */
  n?: number;
  says?: string;
  [key: string]: unknown;
}

/** The job a frame shows. `clipStart` is the first frame of its clip. */
export function jobOf(jobs: Job[], frame: number, clip?: 'pv' | 'film', clipStart = frame): Job | undefined {
  const mine = (kinds: JobKind[]) => jobs.find((j) => kinds.includes(j.kind) && j.f === frame);
  return (
    mine(['last']) ??
    (clip ? undefined : (mine(['room', 'place', 'where']) ?? mine(['pic', 'look']))) ??
    jobs.find((j) => (j.pv ? j.f === frame && clip !== 'film' : j.kind === 'clip' && clip !== 'pv' && j.f === clipStart))
  );
}

const SHOWN = ['uid', 'kind', 'pv', 'on', 'finishing', 'says', 'auto'];

/** Nothing on screen differs: the prompt id and the like are not shown. */
export const sameShown = (a: Job | undefined, b: Job | undefined) => a === b || (!!a && !!b && SHOWN.every((k) => a[k] === b[k]));

/** Changes only when a job starts or finishes its steps, never with a tick. The percent is drawn apart. */
export function saysJob(j: Job): string {
  if (j.finishing) return 'Finishing';
  const words: Partial<Record<JobKind, string>> = {
    pic: 'Generating picture',
    look: j.auto ? 'Updating the 3D scene' : 'Looking at the picture',
    sheet: 'Making the character sheet',
    last: 'Rebuilding the last picture',
  };
  const what = j.says ?? words[j.kind] ?? (j.pv ? 'Making the preview' : 'Rendering clip');
  return what + (j.on ? ', starting' : ', waiting');
}

const FAILED: Partial<Record<JobKind, string>> = {
  clip: 'The clip could not be made.',
  look: 'This picture could not be read.',
  place: 'The place could not be read.',
  where: 'The places to stand could not be found.',
  room: 'The place could not be finished from this camera.',
};

export const failedText = (j: Job, why: unknown) =>
  `${FAILED[j.kind] ?? 'The picture could not be made.'} ${String(why).split('\n')[0]}`;
