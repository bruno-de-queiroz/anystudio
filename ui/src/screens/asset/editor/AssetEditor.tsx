import { memo, useState } from 'react';
import type { GenerateValues } from '../../../components';
import type { AssetType, Id } from '../../../model';
import { useFilm, useOverlayActions } from '../../../state';
import { useMake } from '../../../make';
import { message } from '../changes';
import { generate, type Input, prepare } from './actions';
import { find, type Target } from './draft';
import { EditorForm } from './EditorForm';

export interface AssetEditorProps {
  asset?: Id;
  type?: AssetType;
  state?: Id;
  view?: Id;
  folder?: string;
  onBack: (asset?: Id) => void;
}

export const AssetEditor = memo((props: AssetEditorProps) => {
  const [target, setTarget] = useState<Target>({ asset: props.asset, state: props.state, view: props.view });
  const [fresh] = useState(!props.asset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const type = useFilm((s) => s.project.assets.find((a) => a.id === target.asset)?.t) ?? props.type!;
  const picture = useFilm((s) => find(s.project, target).view?.i);
  const make = useMake();
  const { fail } = useOverlayActions();

  async function run(input: Input, knobs: GenerateValues) {
    const ready = prepare(input, knobs);
    if (typeof ready === 'string') return setError(ready);
    setError('');
    setBusy(true);
    setTarget(ready.target);
    try {
      setTarget(await generate(make, input.project, ready.target, ready.draft));
    } catch (e) {
      setError(message(e));
      fail(e);
    }
    setBusy(false);
  }

  return (
    <EditorForm
      key={`${target.view ?? 'new'}:${picture}`} // another version has another recipe
      {...props}
      type={type}
      target={target}
      fresh={fresh}
      busy={busy}
      error={error}
      onError={setError}
      onGenerate={run}
    />
  );
});
