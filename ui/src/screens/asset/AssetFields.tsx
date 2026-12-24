import { useForm } from '@tanstack/react-form';
import { useState, type ReactNode } from 'react';
import { TextAreaField, TextField } from '../../components';
import { MADE, madeType, renameAsset, updateAsset, type Asset, type Id } from '../../model';
import { useAsset, useFilm, useFilmActions, useJobs } from '../../state';
import { message, remember, undoLast, type Kept } from './changes';
import { SaveRow } from './SaveRow';
import { sizeForm, SizeFields, sizeOf } from './sizes';
import { keepAll, useRegenerate, type Work } from './useRegenerate';

const formOf = (a: Asset) => ({ n: a.n, look: a.look ?? '', how: a.how ?? '', size: sizeForm(a) });

function affected(a: Asset, v: ReturnType<typeof formOf>): Id[] {
  if (!madeType(a.t)) return [];
  const size = sizeOf(a.t, v.size);
  return a.states
    .filter((s) => {
      if (!s.views.length) return false;
      if (v.look.trim() !== (a.look ?? '').trim() && !s.look) return true;
      return (['tall', 'wide', 'kg'] as const).some((k) => size[k] !== a[k] && s[k] === undefined);
    })
    .map((s) => s.id);
}

interface Props {
  id: Id;
  busy: boolean;
  work: Work;
  children: ReactNode;
}

function Form({ asset, busy, work, children }: Omit<Props, 'id'> & { asset: Kept }) {
  const film = useFilmActions();
  const making = useJobs((jobs) => jobs.some((j) => j.kind !== 'look'));
  const regenerate = useRegenerate(work);
  const [error, setError] = useState('');
  const form = useForm({
    defaultValues: formOf(asset),
    onSubmit: ({ value }) => {
      if (value.n.trim() !== asset.n && making) return setError('Wait until the pictures and clips are made, then change the name.');
      const states = affected(asset, value);
      try {
        film.change('Edit asset', (p) => {
          let next = remember(keepAll(p, asset.id, states), asset.id);
          if (value.n.trim() !== asset.n) next = renameAsset(next, asset.id, value.n);
          return updateAsset(next, asset.id, {
            ...(madeType(asset.t) && { look: value.look.trim() || undefined }),
            how: value.how.trim() || undefined,
            ...sizeOf(asset.t, value.size),
          });
        });
      } catch (e) {
        return setError(message(e));
      }
      setError('');
      if (states.length) void regenerate(asset.id, states);
    },
  });
  const made = madeType(asset.t);

  return (
    <>
      <form
        className="tw:grid tw:gap-13"
        data-fields="asset"
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="n">{(f) => <TextField label="Name" maxLength={40} value={f.state.value} onChange={f.handleChange} disabled={busy} data-as="n" />}</form.Field>
        <form.Field name="size">{(f) => <SizeFields type={asset.t} value={f.state.value} onChange={f.handleChange} disabled={busy} />}</form.Field>
        {made && (
          <form.Field name="look">
            {(f) => <TextAreaField label="Description" maxLength={200} placeholder={MADE[made].description} value={f.state.value} onChange={f.handleChange} disabled={busy} data-as="look" />}
          </form.Field>
        )}
        {(asset.t !== 'Character' || asset.how) && (
          <form.Field name="how">
            {(f) => (
              <TextAreaField label="How to use it" note="For every frame. A frame can have its own instead." maxLength={200} placeholder="For example: only the jacket, or: always closed" value={f.state.value} onChange={f.handleChange} disabled={busy} data-as="how" />
            )}
          </form.Field>
        )}
      </form>
      {children}
      <form.Subscribe selector={(s) => s.values}>
        {(v) => (
          <SaveRow
            changed={JSON.stringify(v) !== JSON.stringify(formOf(asset))}
            again={affected(asset, v).length > 0}
            busy={busy}
            error={error}
            className="tw:mt-18 tw:justify-center"
            onSave={() => void form.handleSubmit()}
            onDiscard={() => {
              form.reset();
              setError('');
            }}
            onUndo={asset.before && (() => film.change('Undo the last change', (p) => undoLast(p, asset.id)))}
          />
        )}
      </form.Subscribe>
    </>
  );
}

export function AssetFields({ id, ...rest }: Props) {
  const asset = useAsset(id) as Kept;
  const key = useFilm((s) => {
    const a = s.project.assets.find((x) => x.id === id) as Kept;
    return JSON.stringify([formOf(a), !!a.before]);
  });
  return <Form key={key} asset={asset} {...rest} />;
}
