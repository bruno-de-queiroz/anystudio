import { OVERLAP_FX_KINDS, type FrameSpan, type JoinTo } from '../../lib/flow';

const laps = (k: string | undefined) => !!k && (OVERLAP_FX_KINDS as readonly string[]).includes(k);

export function rangeOf(spans: FrameSpan[], scene?: number) {
  const own = scene === undefined ? spans : spans.filter((x) => x.f.sc === scene);
  const last = own.at(-1);
  if (!last) return { begin: 0, end: 0 };
  // half of a fade belongs to the scene it leaves
  const fade = last.x && !laps(last.x.k) ? last.n / 2 : 0;
  return { begin: own[0]!.a, end: Math.min(spans.at(-1)!.b, last.b + fade) };
}

export function momentAt(spans: FrameSpan[], joins: Record<number, JoinTo | undefined>, t: number) {
  let i = 0;
  while (i < spans.length - 1 && t >= spans[i]!.b) i++;
  const x = spans[i]!;
  const next = spans[i + 1];
  const join = next && joins[x.f.id];
  const lap = laps(x.x?.k);
  const len = lap ? x.n : join ? Math.min(join.len, x.b - x.a) : 0;
  const left = x.b - t;
  const over = len > 0 && left < len ? 1 - left / len : null;
  const before = spans[i - 1];
  const out = x.x && !lap && x.n ? x : null;
  const into = before?.x && !laps(before.x.k) && before.n ? before : null;
  const leaving = !!out && left < out.n / 2;
  const dark = leaving ? 1 - left / (out.n / 2) : into && t - x.a < into.n / 2 ? 1 - (t - x.a) / (into.n / 2) : 0;
  const white = (leaving ? out : into)?.x?.k === 'white';
  return { index: i, over, wipe: lap && x.x?.k === 'wipe', dark, white };
}
