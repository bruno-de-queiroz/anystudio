import { useEffect } from 'react';
import { solidOf } from '../lib/stage';
import { stateById, type Id, type Resolved, type State } from '../model';
import type { StageContext } from './context';
import { bodyOf, propsOf } from './scene';

type Measuring = Pick<StageContext, 'id' | 'api' | 'jobs'>;

const asked = new Map<string, Promise<unknown>>(); // sheets that were tried since the app was opened

async function measureOnce(ctx: Measuring, { asset, state, views }: Measured, kind: 'body' | 'solid'): Promise<unknown> {
  const img = views[0]!.i;
  const key = `${ctx.id} ${img}`;
  const going = asked.get(key);
  if (going) return going.catch(() => undefined);
  const made = ctx.jobs.start({ kind, f: img, img, asset: asset.id, state: state.id }, () => ctx.api[`${kind}Graph`](ctx.id, { image: img }));
  asked.set(key, made);
  return made;
}

export async function measureBody(ctx: Measuring, r: Resolved): Promise<void> {
  if (r.asset.t === 'Character' && r.views[0]?.i && !bodyOf(r.state)) await measureOnce(ctx, r, 'body');
}

type Measured = Pick<Resolved, 'asset' | 'state' | 'views'>;

const hasSheet = ({ views }: Measured) => !!(views[0]?.made as { sheet?: unknown } | undefined)?.sheet;

async function measureSolid(ctx: Measuring, r: Measured): Promise<void> {
  const made = (await measureOnce(ctx, r, 'solid')) as { shape?: string } | undefined;
  if (made && !made.shape) throw new Error(`The sheet of ${r.asset.n} does not show six views apart from each other. Make it again.`);
}

export async function weakSheet(ctx: Measuring & Pick<StageContext, 'project'>, asset: Id, state: Id): Promise<boolean> {
  const at = stateById(ctx.project(), asset, state);
  const r = { ...at, views: at.state.views };
  const made = hasSheet(r) && (solidOf(at.state) ?? (await measureOnce(ctx, r, 'solid')));
  return !!(made && (made as { weak?: boolean }).weak);
}

/** The shapes of the props of a scenario, from their sheets, so that every camera sees them in perspective. */
export async function measureSolids(ctx: Measuring & Pick<StageContext, 'project'>, scenario: State | undefined): Promise<void> {
  const { cast } = propsOf(ctx.project().assets, scenario);
  const all = await Promise.allSettled(cast.filter((r) => hasSheet(r) && !solidOf(r.state)).map((r) => measureSolid(ctx, r)));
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
