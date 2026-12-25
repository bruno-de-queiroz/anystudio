import { useEffect } from 'react';
import type { Resolved } from '../model';
import type { StageContext } from './context';
import { bodyOf } from './scene';

const asked = new Map<string, Promise<unknown>>(); // sheets that were tried since the app was opened

export async function measureBody(ctx: Pick<StageContext, 'id' | 'api' | 'jobs'>, r: Resolved): Promise<void> {
  const img = r.views[0]?.i;
  if (r.asset.t !== 'Character' || !img || bodyOf(r.state)) return;
  const key = `${ctx.id} ${img}`;
  const going = asked.get(key);
  if (going) return void (await going.catch(() => {}));
  const spec = { kind: 'body' as const, f: img, img, asset: r.asset.id, state: r.state.id };
  const made = ctx.jobs.start(spec, () => ctx.api.bodyGraph(ctx.id, { image: img }));
  asked.set(key, made);
  await made;
}

/* every character that is in the view gets the mannequin of its own sheet */
export function useBodies(ctx: StageContext, cast: Resolved[], fail: (text: string) => void): void {
  useEffect(() => {
    for (const r of cast) measureBody(ctx, r).catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
  }, [ctx, cast, fail]);
}
