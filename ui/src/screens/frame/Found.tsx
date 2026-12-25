import { memo } from 'react';
import { Button, Checkbox, Input, Select } from '../../components';
import { shallow, useFileSrc, useFilm, useOverlayActions } from '../../state';
import { useEditFrame, useF, type FoundItem } from './data';
import { useMore } from './more';

const TYPES = ['Character', 'Background', 'Prop'];
const PLURAL: Record<string, string> = { Character: 'Characters', Background: 'Backgrounds', Prop: 'Props' };

export const FoundBoxes = memo(function FoundBoxes({ id, img }: { id: number; img: string }) {
  const found = useF(id, (f) => f.found);
  if (!found || found.img !== img) return null;
  return found.items.map((x, k) =>
    x.keep && x.t !== 'Background' ? (
      <span key={k} className="tw:absolute tw:border-2 tw:border-acc" style={{ left: `${x.b[0] * 100}%`, top: `${x.b[1] * 100}%`, width: `${x.b[2] * 100}%`, height: `${x.b[3] * 100}%` }}>
        <b className="tw:bg-acc tw:px-4 tw:text-xs tw:text-on">{x.n || x.t}</b>
      </span>
    ) : null,
  );
});

export const Found = memo(function Found({ id }: { id: number }) {
  const src = useFileSrc();
  const found = useF(id, (f) => f.found);
  const assets = useFilm((s) => s.project.assets);
  const linked = useF(id, (f) => Object.fromEntries(f.links.map((l) => [l.a, l.s])), shallow) ?? {};
  const edit = useEditFrame(id);
  const more = useMore();
  const { fail } = useOverlayActions();
  if (!found) return null;
  const busy = !!found.busy;
  const dismiss = (
    <Button variant="bare" onClick={() => edit(() => ({ found: undefined }))} data-a="dropFound">
      Dismiss
    </Button>
  );
  const set = (k: number, fields: Partial<FoundItem>, merge?: string) =>
    edit((f) => ({ found: { ...f.found!, items: f.found!.items.map((x, i) => (i === k ? { ...x, ...fields } : x)) } }), merge);

  return (
    <div className="tw:mt-10" data-found="">
      <span className="tw:text-sm tw:text-dim">Found in this picture</span>
      {!found.items.length && <p className="tw:text-dim">Nothing was recognised.</p>}
      {found.items.map((x, k) => {
        const match = assets.find((a) => a.n === x.n && a.t === x.t);
        const [bx, by, bw, bh] = x.b;
        return (
          <div key={k} className="tw:grid tw:grid-cols-[auto_46px_minmax(0,1fr)] tw:items-center tw:gap-10 tw:border-t tw:border-line tw:py-7">
            <Checkbox checked={!!x.keep} disabled={busy} aria-label={`Keep ${x.n || x.t}`} onChange={(keep) => set(k, { keep })} />
            <span
              className="tw:block tw:aspect-[1.2] tw:rounded-md tw:bg-field"
              style={{ backgroundImage: `url("${src(found.img)}")`, backgroundSize: `${100 / bw}% ${100 / bh}%`, backgroundPosition: `${bw > 0.99 ? 0 : (bx / (1 - bw)) * 100}% ${bh > 0.99 ? 0 : (by / (1 - bh)) * 100}%` }}
            />
            <div className="tw:grid tw:gap-4">
              <Input small value={x.n} maxLength={60} placeholder="Name" aria-label="Name" disabled={busy} list={`nm-${x.t}`} onChange={(e) => set(k, { n: e.target.value }, `found:${k}`)} />
              <small className="tw:text-xs tw:text-dim">{match ? `Matches your ${x.t.toLowerCase()}` : x.n ? `New folder: ${PLURAL[x.t]} / ${x.n}` : 'Needs a name'}</small>
              <Select small aria-label="Type" disabled={busy} value={x.t} onChange={(t) => set(k, { t })} options={TYPES.map((t) => ({ value: t, label: t }))} />
              {match && match.t === 'Character' && match.states.length > 1 && (
                <Select small aria-label={`State of ${x.n}`} disabled={busy} value={match.states.some((s) => s.id === x.s) ? x.s! : linked[match.id] ?? match.states[0]!.id} onChange={(s) => set(k, { s })} options={match.states.map((s) => ({ value: s.id, label: s.n }))} />
              )}
            </div>
          </div>
        );
      })}
      {TYPES.map((t) => (
        <datalist key={t} id={`nm-${t}`}>
          {assets.filter((a) => a.t === t).map((a) => (
            <option key={a.id} value={a.n} />
          ))}
        </datalist>
      ))}
      <div className="tw:mt-8 tw:flex tw:items-center tw:gap-8">
        {busy ? (
          <span className="tw:text-dim">{found.busy}</span>
        ) : (
          <>
            {found.items.length > 0 && more.useFound && (
              <Button variant="go" onClick={() => more.useFound!(id).catch(fail)} data-a="useFound">
                Use what is ticked
              </Button>
            )}
            {dismiss}
          </>
        )}
      </div>
    </div>
  );
});
