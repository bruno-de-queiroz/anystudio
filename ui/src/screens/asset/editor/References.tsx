import { memo } from 'react';
import { AddTile, AssetGrid, AssetTile, SectionHeader, Select } from '../../../components';
import { MAX_REFERENCES } from '../../../model';
import { useFiles } from '../../library/files';
import type { Pic } from './draft';

interface Props {
  pics: Pic[];
  onChange: (pics: Pic[]) => void;
  onAdd: () => void;
  adding: boolean;
  placeholder: string;
  disabled?: boolean;
  onKind?: (index: number, kind: NonNullable<Pic['as']>) => void;
}

const KINDS = [
  { value: '', label: 'Shows the place' },
  { value: 'look', label: 'Only colours and materials' },
  { value: 'plan', label: 'Floor plan' },
];

export const References = memo(({ pics, onChange, onAdd, adding, placeholder, disabled, onKind }: Props) => {
  const files = useFiles();
  return (
    <div data-refs="">
      <SectionHeader title="References">
        <span>
          {pics.length} of {MAX_REFERENCES}
        </span>
      </SectionHeader>
      <AssetGrid className="tw:grid-cols-[repeat(auto-fill,minmax(130px,1fr))]!">
        {pics.map((p, k) => (
          <AssetTile
            key={p.i}
            asset={{ id: p.i, name: '', image: files.src(p.i) }}
            mark={k ? undefined : 'Main'}
            title={k ? 'Make this the main picture' : 'The main picture'}
            props={{ 'aria-label': k ? `Make picture ${k + 1} the main one` : 'Main picture' }}
            disabled={disabled}
            onPick={() => k && onChange([p, ...pics.filter((x) => x !== p)])}
            corner={{ icon: 'x', label: `Take out picture ${k + 1}`, tip: 'Take out', onClick: () => onChange(pics.filter((x) => x !== p)) }}
            note={
              p.as === 'plan'
                ? undefined
                : {
                    label: `How to use picture ${k + 1}`,
                    value: p.use,
                    onChange: (use) => onChange(pics.map((x) => (x === p ? { ...p, use } : x))),
                    placeholder,
                    disabled,
                    props: { 'data-cu': k },
                  }
            }
          >
            {onKind && (
              <Select
                small
                className="tw:mt-4"
                aria-label={`What picture ${k + 1} is`}
                options={KINDS}
                value={p.as ?? ''}
                disabled={disabled}
                onChange={(kind) => onKind(k, kind as NonNullable<Pic['as']>)}
                data-cas={k}
              />
            )}
          </AssetTile>
        ))}
        {pics.length < MAX_REFERENCES && (
          <AddTile label="Add reference" onClick={onAdd} aria-expanded={adding} disabled={disabled} data-a="refC" />
        )}
      </AssetGrid>
    </div>
  );
});
