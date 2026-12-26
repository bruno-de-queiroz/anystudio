import { useEffect } from 'react';
import { solidOf } from '../lib/stage';
import type { Resolved, State } from '../model';
import type { StageContext } from './context';
import { bodyOf, propsOf } from './scene';

type Measuring = Pick<StageContext, 'id' | 'api' | 'jobs'>;

const asked = new Map<string, Promise<unknown>>(); // sheets that were tried since the app was opened

async function measureOnce(ctx: Measuring, { asset, state, views }: Resolved, kind: 'body' | 'solid'): Promise<void> {
  const img = views[0]!.i;
  const key = `${ctx.id} ${img}`;
  const going = asked.get(key);
  if (going) return void (await going.catch(() => {}));
  const made = ctx.jobs.start({ kind, f: img, img, asset: asset.id, state: state.id }, () => ctx.api[`${kind}Graph`](ctx.id, { image: img }));
  asked.set(key, made);
  await made;
}

export async function measureBody(ctx: Measuring, r: Resolved): Promise<void> {
  if (r.asset.t === 'Character' && r.views[0]?.i && !bodyOf(r.state)) await measureOnce(ctx, r, 'body');
}

/** The shapes of the props of a scenario, from their sheets, so that every camera sees them in perspective. */
export async function measureSolids(ctx: Measuring & Pick<StageContext, 'project'>, scenario: State | undefined): Promise<void> {
  const { cast } = propsOf(ctx.project().assets, scenario);
  const all = await Promise.allSettled(cast.filter((r) => (r.views[0]?.made as { sheet?: unknown } | undefined)?.sheet && !solidOf(r.state)).map((r) => measureOnce(ctx, r, 'solid')));
  const bad = all.find((r) => r.status === 'rejected');
  if (bad) throw bad.reason;
}

const says = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* every character that is in the view gets the mannequin of its own sheet */
export function useBodies(ctx: StageContext, cast: Resolved[], fail: (text: string) => void): void {
  useEffect(() => {
    for (const r of cast) measureBody(ctx, r).catch((e: unknown) => fail(says(e)));
  }, [ctx, cast, fail]);
}

export function useSolids(ctx: Measuring & Pick<StageContext, 'project'>, scenario: State | undefined, fail: (text: string) => void): void {
  useEffect(() => {
    if (scenario?.room) measureSolids(ctx, scenario).catch((e: unknown) => fail(says(e)));
  }, [ctx, scenario, fail]);
}
