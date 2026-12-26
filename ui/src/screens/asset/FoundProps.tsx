import { FoundList } from '../../components';
import type { Id } from '../../model';
import { editState, useAsset, useAssetMore, useFilmActions, useOverlayActions } from '../../state';

/** The props that were seen in the picture of one view of a scenario or a character, to be ticked, named and used. */
export function FoundProps({ id, state, img }: { id: Id; state: Id; img: string }) {
  const { found } = useAsset(id)!.states.find((s) => s.id === state)!;
  const film = useFilmActions();
  const { fail } = useOverlayActions();
  const more = useAssetMore();
  if (found?.img !== img) return null;
  const edit = (next: typeof found | undefined, merge?: string) => film.change('Edit what was found', (p) => editState(p, id, state, { found: next }), { merge });
  return (
    <FoundList
      {...found}
      types={['Prop']}
      onItem={(k, fields, merge) => edit({ ...found, items: found.items.map((x, i) => (i === k ? { ...x, ...(fields as Partial<typeof x>) } : x)) }, merge)}
      onUse={more.useProps && (() => void more.useProps!(id, state).catch(fail))}
      onDismiss={() => edit(undefined)}
    />
  );
}
