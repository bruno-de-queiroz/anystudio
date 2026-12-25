import { memo, useState } from 'react';
import { AssetBusy, AssetPicker, ReferenceList, type Reference } from '../../components';
import type { Id } from '../../model';
import { editState, shallow, useAsset, useAssetMore, useFilm, useFilmActions, useOverlayActions } from '../../state';
import { pinProp } from '../../stage';
import { useFiles } from '../library/files';
import { tileOf } from '../library/tile';

interface Props {
  id: Id;
  state: Id;
  onOpen: (asset: Id) => void;
}

/** The props of a scenario in one state: found in its views or added by hand. Where they stand is set in its panorama. */
export const ScenarioProps = memo(function ScenarioProps({ id, state, onOpen }: Props) {
  const at = useAsset(id)!.states.find((s) => s.id === state)!;
  const props = useFilm((s) => s.project.assets.filter((a) => a.t === 'Prop'), shallow);
  const film = useFilmActions();
  const { toast } = useOverlayActions();
  const more = useAssetMore();
  const { src } = useFiles();
  const [adding, setAdding] = useState(false);
  const pins = at.props ?? {};

  const items: Reference[] = props.filter((a) => pins[a.id]).map((a) => ({ ...tileOf(a, src), busy: <AssetBusy asset={a.id} state={a.states[0]!.id} /> }));
  const add = (prop: Id) => {
    film.change('Add prop to scenario', (p) => pinProp(p, id, state, prop));
    setAdding(false);
  };
  const remove = (prop: Id) => {
    const { [prop]: _gone, ...rest } = pins;
    const done = film.change('Take prop out of scenario', (p) => editState(p, id, state, { props: rest }));
    toast({ text: 'The prop is taken out of this scenario.', undo: () => film.undoStep(done.step) });
  };
  return (
    <section data-scenario-props={state}>
      <ReferenceList
        title="Props in this scenario"
        place="scenario"
        small
        items={items}
        adding={adding}
        onToggleAdd={() => setAdding(!adding)}
        picker={
          <AssetPicker
            assets={props.filter((a) => !pins[a.id]).map((a) => tileOf(a, src))}
            onPick={add}
            actions={[
              ...(more.newAsset ? [{ label: 'New prop', onClick: () => more.newAsset!('Prop', add) }] : []),
              ...(more.library ? [{ label: 'Library or file', onClick: () => more.library!('Prop', add) }] : []),
            ]}
          />
        }
        onOpen={onOpen}
        onRemove={remove}
      />
    </section>
  );
});
