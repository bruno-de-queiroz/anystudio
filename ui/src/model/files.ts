/** Which files something holds, so that deleting can ask which of them nothing else uses (unusedFiles). */

/** Every picture or sound that is kept under `i`, also in versions and the last change. Recipes only point at others. */
export function filesIn(o: unknown, out: Set<string> = new Set()): string[] {
  if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) {
      if (k === 'i' && typeof v === 'string' && v) out.add(v);
      else if (k !== 'made') filesIn(v, out);
    }
  return [...out];
}
