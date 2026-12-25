import { memo } from 'react';
import { FoundList } from '../../components';
import { typeName, type AssetType } from '../../model';
import { shallow, useOverlayActions } from '../../state';
import { useEditFrame, useF } from './data';
import { useMore } from './more';

const TYPES: AssetType[] = ['Character', 'Background', 'Prop'];

export const FoundBoxes = memo(function FoundBoxes({ id, img }: { id: number; img: string }) {
  const found = useF(id, (f) => f.found);
  if (!found || found.img !== img) return null;
  return found.items.map((x, k) =>
    x.keep && x.t !== 'Background' ? (
      <span key={k} className="tw:absolute tw:border-2 tw:border-acc" style={{ left: `${x.b[0] * 100}%`, top: `${x.b[1] * 100}%`, width: `${x.b[2] * 100}%`, height: `${x.b[3] * 100}%` }}>
        <b className="tw:bg-acc tw:px-4 tw:text-xs tw:text-on">{x.n || typeName(x.t)}</b>
      </span>
    ) : null,
  );
});

export const Found = memo(function Found({ id }: { id: number }) {
  const found = useF(id, (f) => f.found);
  const linked = useF(id, (f) => Object.fromEntries(f.links.map((l) => [l.a, l.s])), shallow);
  const edit = useEditFrame(id);
  const more = useMore();
  const { fail } = useOverlayActions();
  if (!found) return null;
  return (
    <FoundList
      {...found}
      types={TYPES}
      linked={linked}
      onItem={(k, fields, merge) => edit((f) => ({ found: { ...f.found!, items: f.found!.items.map((x, i) => (i === k ? { ...x, ...fields } : x)) } }), merge)}
      onUse={more.useFound && (() => void more.useFound!(id).catch(fail))}
      onDismiss={() => edit(() => ({ found: undefined }))}
    />
  );
});
