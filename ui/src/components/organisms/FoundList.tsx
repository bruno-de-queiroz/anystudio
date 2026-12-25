import { useId } from 'react';
import { CATEGORY, typeName, type AssetType } from '../../model';
import { useFileSrc, useFilm } from '../../state';
import { Button, Checkbox, Input, Select, type DataProps } from '../atoms';

export interface FoundThing {
  t: string;
  n: string;
  s?: string;
  keep?: boolean;
  b: [number, number, number, number];
}

export interface FoundListProps extends DataProps {
  img: string;
  busy?: string;
  items: FoundThing[];
  types: AssetType[];
  linked?: Record<string, string>; // the state in which an asset is used now
  onItem: (k: number, fields: Partial<FoundThing>, merge?: string) => void;
  onUse?: () => void;
  onDismiss: () => void;
}

/** What was seen in a picture, to be ticked, named and used. */
export function FoundList({ img, busy: says, items, types, linked = {}, onItem: set, onUse, onDismiss, ...rest }: FoundListProps) {
  const src = useFileSrc();
  const assets = useFilm((s) => s.project.assets);
  const names = useId();
  const busy = !!says;

  return (
    <div className="tw:mt-10" data-found="" {...rest}>
      <span className="tw:text-sm tw:text-dim">Found in this picture</span>
      {!items.length && <p className="tw:text-dim">Nothing was recognised.</p>}
      {items.map((x, k) => {
        const match = assets.find((a) => a.n === x.n && a.t === x.t);
        const [bx, by, bw, bh] = x.b;
        return (
          <div key={k} className="tw:grid tw:grid-cols-[auto_46px_minmax(0,1fr)] tw:items-center tw:gap-10 tw:border-t tw:border-line tw:py-7">
            <Checkbox checked={!!x.keep} disabled={busy} aria-label={`Keep ${x.n || x.t}`} onChange={(keep) => set(k, { keep })} />
            <span
              className="tw:block tw:aspect-[1.2] tw:rounded-md tw:bg-field"
              style={{ backgroundImage: `url("${src(img)}")`, backgroundSize: `${100 / bw}% ${100 / bh}%`, backgroundPosition: `${bw > 0.99 ? 0 : (bx / (1 - bw)) * 100}% ${bh > 0.99 ? 0 : (by / (1 - bh)) * 100}%` }}
            />
            <div className="tw:grid tw:gap-4">
              <Input small value={x.n} maxLength={60} placeholder="Name" aria-label="Name" disabled={busy} list={`${names}-${x.t}`} onChange={(e) => set(k, { n: e.target.value }, `found:${k}`)} />
              <small className="tw:text-xs tw:text-dim">{match ? `Matches your ${typeName(x.t).toLowerCase()}` : x.n ? `New folder: ${CATEGORY[x.t as AssetType]} / ${x.n}` : 'Needs a name'}</small>
              {types.length > 1 && <Select small aria-label="Type" disabled={busy} value={x.t} onChange={(t) => set(k, { t })} options={types.map((t) => ({ value: t, label: typeName(t) }))} />}
              {match && match.t === 'Character' && match.states.length > 1 && (
                <Select small aria-label={`State of ${x.n}`} disabled={busy} value={match.states.some((s) => s.id === x.s) ? x.s! : linked[match.id] ?? match.states[0]!.id} onChange={(s) => set(k, { s })} options={match.states.map((s) => ({ value: s.id, label: s.n }))} />
              )}
            </div>
          </div>
        );
      })}
      {types.map((t) => (
        <datalist key={t} id={`${names}-${t}`}>
          {assets.filter((a) => a.t === t).map((a) => (
            <option key={a.id} value={a.n} />
          ))}
        </datalist>
      ))}
      <div className="tw:mt-8 tw:flex tw:items-center tw:gap-8">
        {busy ? (
          <span className="tw:text-dim">{says}</span>
        ) : (
          <>
            {items.length > 0 && onUse && (
              <Button variant="go" onClick={onUse} data-a="useFound">
                Use what is ticked
              </Button>
            )}
            <Button variant="bare" onClick={onDismiss} data-a="dropFound">
              Dismiss
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
