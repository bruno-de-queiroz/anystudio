import { memo, useState } from 'react';
import { AssetBusy, AssetPicker, Button, FoundList, ReferenceList, type Reference } from '../../components';
import type { Id } from '../../model';
import { editState, shallow, useAsset, useAssetMore, useFilm, useFilmActions, useJobs, useOverlayActions } from '../../state';
import { pinProp } from '../../stage';
import { useFiles } from '../library/files';
import { tileOf } from '../library/tile';

interface Props {
  id: Id;
  state: Id;
  onOpen: (asset: Id) => void;
  onCamera?: () => void;
}

/** The props of a scenario in one state: found in its picture or added by hand. Where they stand is set in its camera view. */
export const ScenarioProps = memo(function ScenarioProps({ id, state, onOpen, onCamera }: Props) {
  const at = useAsset(id)!.states.find((s) => s.id === state)!;
  const props = useFilm((s) => s.project.assets.filter((a) => a.t === 'Prop'), shallow);
  const reading = useJobs((jobs) => jobs.some((j) => (j.kind === 'look' || j.kind === 'place') && j.asset === id && j.state === state));
  const film = useFilmActions();
  const { fail, toast } = useOverlayActions();
  const more = useAssetMore();
  const { src } = useFiles();
  const [adding, setAdding] = useState(false);
  const pins = at.props ?? {};
  const found = at.found?.img === at.views[0]?.i ? at.found : undefined;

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
  const edit = (next: typeof found, merge?: string) => film.change('Edit what was found', (p) => editState(p, id, state, { found: next }), { merge });

  return (
    <section data-scenario-props={state}>
      <ReferenceList
        title="Props in this scenario"
        place="scenario"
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
      <div className="tw:flex tw:flex-wrap tw:gap-8">
        {more.extractProps && (
          <Button icon="scan" disabled={!at.views[0] || reading || !!found?.busy} onClick={() => more.extractProps!(id, state).catch(fail)} data-a="extractProps">
            Extract props
          </Button>
        )}
        <Button icon="camera" disabled={!at.views[0] || !onCamera} title="Move the props to where they stand in this scenario" onClick={onCamera} data-a="pinProps">
          Place in camera
        </Button>
      </div>
      {found && (
        <FoundList
          {...found}
          types={['Prop']}
          onItem={(k, fields, merge) => edit({ ...found, items: found.items.map((x, i) => (i === k ? { ...x, ...(fields as Partial<typeof x>) } : x)) }, merge)}
          onUse={more.useProps && (() => void more.useProps!(id, state).catch(fail))}
          onDismiss={() => edit(undefined)}
        />
      )}
    </section>
  );
});
