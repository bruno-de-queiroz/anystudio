import { useForm } from '@tanstack/react-form';
import { useState, type ReactNode } from 'react';
import { Collapsible, TextAreaField, TextField } from '../../components';
import { DIMENSIONS, MADE, madeType, updateState, type Asset, type Id, type State } from '../../model';
import { useAsset, useFilm, useFilmActions } from '../../state';
import { message, remember } from './changes';
import { SaveRow } from './SaveRow';
import { sizeForm, SizeFields, sizeOf } from './sizes';
import { keepAll, useRegenerate, type Work } from './useRegenerate';

const ROW = 'tw:grid tw:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] tw:gap-x-18 tw:gap-y-10';
const formOf = (s: State) => ({ n: s.n, wear: s.wear ?? '', note: (s.note as string | undefined) ?? '', look: s.look ?? '', size: sizeForm(s) });

function fieldsOf(t: Asset['t'], v: ReturnType<typeof formOf>) {
  return {
    n: v.n.trim(),
    wear: v.wear.trim() || undefined,
    note: v.note.trim() || undefined,
    look: v.look.trim() || undefined,
    ...sizeOf(t, v.size),
  };
}

const overrides = ({ size, look }: ReturnType<typeof formOf>) =>
  [size.cm && `${size.cm} cm`, size.w && `${size.w} cm wide`, size.kg && `${size.kg} kg`, look.trim()].filter(Boolean).join(', ');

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
  children: ReactNode;
}

function Form({ asset, state, busy, work, children }: Omit<Props, 'id' | 'state'> & { asset: Asset; state: State }) {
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
    <>
      <form
        className="tw:grid tw:gap-10"
        data-fields="state"
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <div className={ROW}>
          <form.Field name="n">{(f) => <TextField label="State name" maxLength={40} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="n" />}</form.Field>
          {wearLabel && (
            <form.Field name="wear">{(f) => <TextAreaField label={wearLabel} maxLength={160} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="wear" />}</form.Field>
          )}
          <form.Field name="note">{(f) => <TextAreaField label="Note" maxLength={200} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="note" />}</form.Field>
        </div>
        {(made || DIMENSIONS[asset.t]) && (
          <form.Subscribe selector={(s) => overrides(s.values)}>
            {(note) => (
              <Collapsible label="Own look and size" note={note} data-own="">
                <div className={ROW}>
                  <form.Field name="size">{(f) => <SizeFields type={asset.t} value={f.state.value} hints={sizeForm(asset)} onChange={f.handleChange} disabled={busy} />}</form.Field>
                  {made && (
                    <form.Field name="look">
                      {(f) => <TextAreaField label="Look in this state" maxLength={200} placeholder={asset.look || MADE[made].description} value={f.state.value} onChange={f.handleChange} disabled={busy} data-ss="look" />}
                    </form.Field>
                  )}
                </div>
              </Collapsible>
            )}
          </form.Subscribe>
        )}
      </form>
      {children}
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
    </>
  );
}

export function StateFields({ id, state, ...rest }: Props) {
  const asset = useAsset(id)!;
  const found = asset.states.find((s) => s.id === state)!;
  const key = useFilm((s) => JSON.stringify([state, formOf(s.project.assets.find((a) => a.id === id)!.states.find((x) => x.id === state)!)]));
  return <Form key={key} asset={asset} state={found} {...rest} />;
}
