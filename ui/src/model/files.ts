/** Which files belong to what, so that deleting takes only those that nothing else uses. */
import type { Project } from './project';

/** Every picture or sound that is kept under `i`, also in versions and the last change. Recipes only point at others. */
export function filesIn(o: unknown, out: Set<string> = new Set()): string[] {
  if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) {
      if (k === 'i' && typeof v === 'string' && v) out.add(v);
      else if (k !== 'made') filesIn(v, out);
    }
  return [...out];
}

/** Those of the files that the film no longer names anywhere. */
export function unusedFiles(p: Project, files: string[]): string[] {
  const rest = JSON.stringify(p, (k, v) => (k === 'with' ? undefined : (v as unknown)));
  return files.filter((f) => !rest.includes(JSON.stringify(f)));
}
