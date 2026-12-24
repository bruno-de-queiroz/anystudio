/** What is its own in one state: name, clothes or light, note, and a look and size of its own when switched on. */
import { useForm } from '@tanstack/react-form';
import { memo, useState } from 'react';
import { SectionHeader, Switch, TextAreaField, TextField } from '../../components';
import { DIMENSIONS, MADE, madeType, updateState, type Asset, type Id, type State } from '../../model';
import { useAsset, useFilm, useFilmActions } from '../../state';
import { message, remember } from './changes';
import { SaveRow } from './SaveRow';
import { sizeForm, SizeFields, sizeOf } from './sizes';
import { keepAll, useRegenerate, type Work } from './useRegenerate';

const ownOf = (s: State) => !!(s.look || s.tall || s.wide || s.kg);
const formOf = (s: State) => ({ n: s.n, wear: s.wear ?? '', note: (s.note as string | undefined) ?? '', own: ownOf(s), look: s.look ?? '', size: sizeForm(s) });

/** What the form stands for: with the switch off, nothing of its own. */
function fieldsOf(t: Asset['t'], v: ReturnType<typeof formOf>) {
  return {
    n: v.n.trim(),
    wear: v.wear.trim() || undefined,
    note: v.note.trim() || undefined,
    look: (v.own && v.look.trim()) || undefined,
    ...sizeOf(t, v.own ? v.size : { cm: '', w: '', kg: '' }),
  };
}

const shows = (asset: Asset, state: State, v: ReturnType<typeof formOf>) => {
  if (!madeType(asset.t) || !state.views.length) return false;
  const next = fieldsOf(asset.t, v);
  return (['wear', 'look', 'tall', 'wide', 'kg'] as const).some((k) => (next[k] ?? '') !== (state[k] ?? ''));
};

interface Props {
  id: Id;
  state: Id;
  busy: boolean;
  work: Work;
}

function Form({ asset, state, busy, work }: { asset: Asset; state: State; busy: boolean; work: Work }) {
  const film = useFilmActions();
  const regenerate = useRegenerate(work);
  const [error, setError] = useState('');
  const made = madeType(asset.t);
  const wearLabel = made && MADE[made].wear;
  const form = useForm({
    defaultValues: formOf(state),
    onSubmit: ({ value }) => {
      const fields = fieldsOf(asset.t, value);
      if (!fields.n) return setError('A state needs a name.');
      if (asset.states.some((s) => s.id !== state.id && s.n === fields.n)) return setError('That name is already used. Choose another.');
      const again = shows(asset, state, value);
      try {
        film.change('Edit state', (p) => updateState(remember(again ? keepAll(p, asset.id, [state.id]) : p, asset.id), asset.id, state.id, fields));
      } catch (e) {
        return setError(message(e));
      }
      setError('');
      if (again) void regenerate(asset.id, [state.id]);
    },
  });

  return (
    <form
      className="tw:grid tw:gap-13"
      data-fields="state"
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="n">{(f) => <TextField label="State name" maxLength={40} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="n" />}</form.Field>
      {wearLabel && (
        <form.Field name="wear">{(f) => <TextAreaField label={wearLabel} maxLength={160} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="wear" />}</form.Field>
      )}
      <form.Field name="note">{(f) => <TextAreaField label="Note" maxLength={200} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="note" />}</form.Field>
      {(made || DIMENSIONS[asset.t]) && (
        <form.Field name="own">
          {(own) => (
            <>
              <div className="tw:flex tw:items-center tw:gap-8">
                <Switch aria-label="Own look and size" checked={own.state.value} onChange={own.handleChange} disabled={busy} data-own="" />
                <span>Own look and size</span>
              </div>
              {own.state.value && (
                <>
                  <form.Field name="size">{(f) => <SizeFields type={asset.t} value={f.state.value} hints={sizeForm(asset)} onChange={f.handleChange} disabled={busy} />}</form.Field>
                  {made && (
                    <form.Field name="look">
                      {(f) => <TextAreaField label="Look in this state" maxLength={200} placeholder={asset.look || MADE[made].description} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="look" />}
                    </form.Field>
                  )}
                </>
              )}
            </>
          )}
        </form.Field>
      )}
      <form.Subscribe selector={(s) => s.values}>
        {(v) => (
          <SaveRow
            changed={JSON.stringify(fieldsOf(asset.t, v)) !== JSON.stringify(fieldsOf(asset.t, formOf(state)))}
            again={shows(asset, state, v)}
            busy={busy}
            error={error}
            onSave={() => void form.handleSubmit()}
            onDiscard={() => {
              form.reset();
              setError('');
            }}
          />
        )}
      </form.Subscribe>
    </form>
  );
}

export const StateFields = memo(({ id, state, busy, work }: Props) => {
  const asset = useAsset(id)!;
  const found = asset.states.find((s) => s.id === state)!;
  const key = useFilm((s) => JSON.stringify([state, formOf(s.project.assets.find((a) => a.id === id)!.states.find((x) => x.id === state)!)]));
  return (
    <section className="tw:mt-18 tw:border-t tw:border-line tw:pt-14">
      <SectionHeader title={`In the state ${found.n}`} />
      <Form key={key} asset={asset} state={found} busy={busy} work={work} />
    </section>
  );
});
