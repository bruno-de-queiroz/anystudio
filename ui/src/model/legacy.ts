/** One state of an asset in the shape of format 1, so that the old scripts can read it during the move. */
import type { OldAsset, OldView, OldWords } from './old';
import type { Asset, State, Version, View } from './types';

const tidy = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const oldView = ({ id: _id, ...v }: View): OldView => v;

/** Views back into the flat fields: the first one is the asset's own picture. */
function pictures(t: string, views: View[]): OldWords {
  const [main, ...rest] = views;
  return tidy({
    i: main?.i,
    vn: main?.n || undefined,
    say: main?.say,
    made: main?.made,
    one: t === 'Character' && main?.multi === '' ? true : undefined,
    vs: rest.length ? rest.map(oldView) : undefined,
  });
}

const oldVersion = (t: string, v: Version): OldWords =>
  tidy({ ...pictures(t, v.views), look: v.look, wear: v.wear });

export function flat(asset: Asset, state: State = asset.states[0]!): OldAsset {
  const { id: _id, states: _states, oldLook: _oldLook, ...own } = asset as Asset & { oldLook?: string };
  return tidy({
    ...own,
    ...pictures(asset.t, state.views),
    look: state.look ?? asset.look,
    wear: state.wear,
    tall: state.tall ?? asset.tall,
    wide: state.wide ?? asset.wide,
    kg: state.kg ?? asset.kg,
    vers: state.vers?.map((v) => oldVersion(asset.t, v)),
    room: state.room,
  }) as OldAsset;
}
