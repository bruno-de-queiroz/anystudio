export function filesIn(o: unknown, out: Set<string> = new Set()): string[] {
  if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) {
      if (k === 'i' && typeof v === 'string' && v) out.add(v);
      else if (k !== 'made') filesIn(v, out);
    }
  return [...out];
}
