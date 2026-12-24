/** The frames that show an asset, under the state they use, where it can be changed. */
import { memo } from 'react';
import { Button, SectionHeader, StateSelect } from '../../components';
import { framesUsing, type Id } from '../../model';
import { framesUsingState, useAsset, useFilm, useFilmActions, useFrame } from '../../state';

interface RowProps {
  asset: Id;
  state: Id;
  frame: number;
  onOpen: (frame: number) => void;
}

const Row = memo(({ asset, state, frame, onOpen }: RowProps) => {
  const found = useFrame(frame);
  const number = useFilm((s) => s.project.frames.findIndex((f) => f.id === frame) + 1);
  const { n, states } = useAsset(asset)!;
  const film = useFilmActions();
  const words = String(found?.action || found?.script || found?.ask || '').trim();
  return (
    <li className="tw:flex tw:items-center tw:gap-8" data-used={frame}>
      <Button variant="bare" title={`Open frame ${number}`} className="tw:flex tw:min-w-0 tw:flex-1 tw:gap-12 tw:text-left" onClick={() => onOpen(frame)}>
        <b className="tw:flex-none tw:text-ink">Frame {number}</b>
        <span className="tw:truncate">{words || 'No description yet'}</span>
      </Button>
      {states.length > 1 && (
        <StateSelect name={`${n} in frame ${number}`} states={states} value={state} onChange={(s) => film.setState({ level: 'frame', id: frame }, asset, s)} small className="tw:w-auto! tw:max-w-[46%] tw:flex-none" />
      )}
    </li>
  );
});

export const UsedIn = memo(({ asset, onOpen }: { asset: Id; onOpen: (frame: number) => void }) => {
  const states = useAsset(asset)!.states;
  // one text for what is shown, so that other changes draw nothing
  const shown = useFilm((s) => states.map((st) => framesUsingState(s.project, asset, st.id).map((f) => f.id).join()).join('|'));
  const count = useFilm((s) => framesUsing(s.project, asset).length);
  const groups = shown.split('|').map((g) => (g ? g.split(',').map(Number) : []));
  return (
    <section className="tw:mt-18 tw:border-t tw:border-line tw:pt-14" data-usedin="">
      <SectionHeader title="Used in">
        <span>{count ? `${count} ${count > 1 ? 'frames' : 'frame'}` : ''}</span>
      </SectionHeader>
      {!count && <p className="tw:text-dim">Not in any frame yet.</p>}
      {states.map((s, k) =>
        groups[k]?.length ? (
          <div key={s.id} data-used-state={s.id}>
            {states.length > 1 && <small className="tw:mt-6 tw:block tw:text-xs tw:text-dim">{s.n}</small>}
            <ul className="tw:m-0 tw:list-none tw:p-0">
              {groups[k].map((f) => (
                <Row key={f} asset={asset} state={s.id} frame={f} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </section>
  );
});
