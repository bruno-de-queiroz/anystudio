/** The states of an asset: choose, add, reorder, delete. The first one is the default. */
import { memo, useState } from 'react';
import { Button, ConfirmDialog, Field, IconButton, Popover, Select, Tabs } from '../../components';
import { addState, duplicateState, moveState, removeState, type Id, type State } from '../../model';
import { framesUsingState, useAsset, useFilm, useFilmActions, useOverlayActions } from '../../state';

function DeleteState({ asset, state, states, onClose, onChoose }: { asset: Id; state: State; states: State[]; onClose: () => void; onChoose: (id: Id) => unknown }) {
  const others = states.filter((s) => s.id !== state.id);
  const [to, setTo] = useState(others[0]!.id);
  const used = useFilm((s) => framesUsingState(s.project, asset, state.id).length);
  const film = useFilmActions();
  const { toast } = useOverlayActions();
  const remove = async () => {
    onClose();
    // first away from the state: an address that names a deleted state leads back to the film
    await onChoose(to);
    const done = film.change('Delete state', (p) => removeState(p, asset, state.id, to));
    toast({ text: `${state.n} is deleted.`, undo: () => film.undoStep(done.step) });
  };
  return (
    <ConfirmDialog open title={`Delete the state ${state.n}?`} action={`Delete ${state.n}`} danger onConfirm={() => void remove()} onCancel={onClose} data-dialog="delete-state">
      <p>{used ? `${used} ${used === 1 ? 'frame uses' : 'frames use'} it.` : 'No frame uses it.'}</p>
      <Field label="The state that takes its place in the frames">
        <Select aria-label="Replacement state" options={others.map((s) => ({ value: s.id, label: s.n }))} value={to} onChange={setTo} data-replacement="" />
      </Field>
    </ConfirmDialog>
  );
}

export const StateTabs = memo(({ asset, state, onChoose }: { asset: Id; state: Id; onChoose: (id: Id) => unknown }) => {
  const states = useAsset(asset)!.states;
  const film = useFilmActions();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const at = states.findIndex((s) => s.id === state);
  const now = states[at]!;

  const add = (copy: boolean) => {
    let id = '';
    film.change('Add state', (p) => {
      const made = copy ? duplicateState(p, asset, state) : addState(p, asset, { n: 'New state' });
      id = made.id;
      return made.project;
    });
    setAdding(false);
    onChoose(id);
  };
  const move = (to: number) => film.change('Move state', (p) => moveState(p, asset, state, to));

  return (
    <div data-states="">
      <Tabs
        label="States"
        look="plain"
        value={state}
        onChange={onChoose}
        tabs={states.map((s, k) => ({ id: s.id, label: k ? s.n : `${s.n} (default)`, props: { 'data-state-tab': s.id } }))}
      >
      <Popover
        label="Add state"
        side="bottom"
        open={adding}
        onOpenChange={setAdding}
        className="tw:flex tw:flex-col tw:gap-6"
        trigger={
          <Button variant="bare" icon="plus" data-a="addState">
            Add state
          </Button>
        }
      >
        <Button onClick={() => add(false)} data-a="addEmpty">
          Empty
        </Button>
        <Button onClick={() => add(true)} data-a="addCopy">
          Copy of {now.n}
        </Button>
      </Popover>
      <span className="tw:flex-1" />
      <IconButton icon="left" label="Move state left" tip="The first state is the default" disabled={at === 0} onClick={() => move(at - 1)} data-a="stateLeft" />
      <IconButton icon="right" label="Move state right" disabled={at === states.length - 1} onClick={() => move(at + 1)} data-a="stateRight" />
      <IconButton icon="trash" label={`Delete state ${now.n}`} disabled={states.length < 2} onClick={() => setDeleting(true)} data-a="delState" />
      </Tabs>
      {deleting && <DeleteState asset={asset} state={now} states={states} onClose={() => setDeleting(false)} onChoose={onChoose} />}
    </div>
  );
});
