import { useState } from 'react';
import type { DataProps } from '../atoms';
import { fileSrc } from '../../api';
import type { AssetType, Id, Place, Resolved } from '../../model';
import { useFilm, useFilmActions, useResolved } from '../../state';
import type { Reference, TileInfo } from '../molecules';
import { AssetPicker } from './AssetPicker';
import { ReferenceList } from './ReferenceList';

/** The kinds in the order of the old references, the one "Other" only when it is used. */
const KINDS: AssetType[] = ['Character', 'Background', 'Prop', 'Light', 'Style', 'Sound', 'Map', 'Other'];
const TITLES: Record<AssetType, string> = {
  Character: 'Characters',
  Background: 'Backgrounds',
  Prop: 'Props',
  Light: 'Light',
  Style: 'Styles',
  Sound: 'Sounds',
  Map: 'Maps',
  Other: 'Other',
};

const toRef = (r: Resolved, filmId: string, level: Place['level']): Reference => ({
  id: r.asset.id,
  name: r.asset.n,
  image: r.views[0] && fileSrc(filmId, r.views[0].i),
  sheet: r.asset.t === 'Character',
  sound: r.asset.t === 'Sound',
  notes: r.from !== level ? [`From the ${r.from}`] : undefined,
  states: r.asset.states.map((s) => ({ id: s.id, n: s.n })),
  stateId: r.state.id,
});

/** The assets a film, a scene or a frame uses, by kind. Each one has its state; a picker adds more. */
export function LinkedAssets({ at, onOpen, className, ...rest }: { at: Place; onOpen: (asset: Id) => void; className?: string } & DataProps) {
  const film = useFilmActions();
  const filmId = useFilm((s) => s.id ?? '');
  const assets = useFilm((s) => s.project.assets);
  const used = useResolved(at);
  const [adding, setAdding] = useState<AssetType | null>(null);

  return (
    <div className={className} {...rest}>
      {KINDS.filter((t) => t !== 'Other' || used.some((r) => r.asset.t === t)).map((t) => {
        const items = used.filter((r) => r.asset.t === t);
        const taken = new Set(items.map((r) => r.asset.id));
        const choices: TileInfo[] = assets
          .filter((a) => a.t === t && !taken.has(a.id))
          .map((a) => ({ id: a.id, name: a.n, image: a.states[0]?.views[0] && fileSrc(filmId, a.states[0].views[0].i), sheet: t === 'Character', sound: t === 'Sound' }));
        const title = at.level === 'scene' && t === 'Background' ? 'Set' : TITLES[t];
        return (
          <ReferenceList
            key={t}
            title={title}
            items={items.map((r) => toRef(r, filmId, at.level))}
            adding={adding === t}
            onToggleAdd={() => setAdding(adding === t ? null : t)}
            picker={
              <AssetPicker assets={choices} onPick={(id) => { film.link(at, id); setAdding(null); }} />
            }
            onOpen={onOpen}
            onRemove={(id) => film.unlink(at, id)}
            onState={(id, state) => film.setState(at, id, state)}
            data-kind={t}
          />
        );
      })}
    </div>
  );
}
