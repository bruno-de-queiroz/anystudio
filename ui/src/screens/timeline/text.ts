import { cameraWords, dot, formatAspect } from '../../lib/prompts/clip';
import { ROLES, type AssetType, type Level, type RoleId } from '../../model';

type Notes = Record<string, unknown>;
export interface Noted {
  d?: Partial<Record<RoleId, Notes>>;
  director?: Notes;
  art?: Notes;
  photo?: Notes;
  sound?: Notes;
  script?: unknown;
  cam?: unknown;
}

const ALL: AssetType[] = ['Character', 'Background', 'Prop', 'Style', 'Light', 'Map', 'Sound', 'Other'];
const SEEN: Record<RoleId, AssetType[]> = {
  director: ALL,
  art: ['Character', 'Background', 'Prop', 'Style', 'Map', 'Other'],
  photo: ['Character', 'Background', 'Light', 'Style', 'Map', 'Other'],
  sound: ['Character', 'Sound', 'Other'],
};
export const sees = (role: RoleId, type: AssetType) => SEEN[role].includes(type);

const say = (v: unknown) => (typeof v === 'string' ? v : '');

export function brief(holder: Noted | undefined, level: Exclude<Level, 'frame'>, role: RoleId): string {
  const notes = level === 'film' ? holder?.[role] : holder?.d?.[role];
  const fields = ROLES[role][level].slice(level === 'scene' && role === 'director' ? 1 : 0);
  return fields.map(([key]) => dot(say(notes?.[key]))).filter(Boolean).join(' ') || 'No notes yet';
}

export function frameLane(frame: Noted, role: RoleId, format: string): { text: string; empty: boolean } {
  if (role === 'director') {
    const script = say(frame.script);
    return { text: script || 'No script yet', empty: !script };
  }
  const values = ROLES[role].frame.map(([key]) => say(frame.d?.[role]?.[key])).filter(Boolean);
  const cam = frame.cam as Parameters<typeof cameraWords>[0] | undefined;
  if (role === 'photo' && cam) values.unshift(`${cam.lens} mm, ${cameraWords(cam, formatAspect(format))}`);
  return { text: values.join('. ') || 'Follows the scene', empty: !values.length };
}
