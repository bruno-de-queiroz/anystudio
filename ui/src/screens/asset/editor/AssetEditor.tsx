/** Making or editing one view of a state, or a new asset with its first one. */
import { memo, useState, type ReactNode } from 'react';
import type { CameraPanelProps, GenerateValues } from '../../../components';
import type { AssetType, Id } from '../../../model';
import { useFilm, useOverlayActions } from '../../../state';
import { useMake } from '../../../make';
import { message } from '../changes';
import { generate, type Input, prepare } from './actions';
import type { Target } from './draft';
import { EditorForm } from './EditorForm';

export interface AssetEditorProps {
  /** Without it a new asset is made, of `type`. */
  asset?: Id;
  type?: AssetType;
  state?: Id;
  /** Without it the view is new. */
  view?: Id;
  /** The library folder a new asset goes into. */
  folder?: string;
  /** Back; with the asset when one was made or saved. */
  onBack: (asset?: Id) => void;
  stage?: ReactNode;
  camera?: CameraPanelProps;
}

export const AssetEditor = memo((props: AssetEditorProps) => {
  const [target, setTarget] = useState<Target>({ asset: props.asset, state: props.state, view: props.view });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const type = useFilm((s) => s.project.assets.find((a) => a.id === target.asset)?.t) ?? props.type!;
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
      // a view that was just made shows its own recipe
      key={target.view ?? 'new'}
      {...props}
      type={type}
      target={target}
      busy={busy}
      error={error}
      onError={setError}
      onGenerate={run}
    />
  );
});
