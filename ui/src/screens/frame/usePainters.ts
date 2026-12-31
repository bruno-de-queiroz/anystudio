import { useMemo } from 'react';
import type { ModelInfo } from '../../api';
import { frameModels, type ModelInfo as Offer } from '../../lib/prompts/picture/models';
import { closedRoom } from '../../lib/stage';
import { roomOf } from '../../stage/scene';
import { shallow, useResolved } from '../../state';
import { useF } from './data';

/** only: the models that can follow the figures of this frame in their place, nothing when any model will do. over: the figures are in the picture that is painted over. */
export function usePainters(id: number, models: ModelInfo[] | undefined): { only?: string[]; over: boolean } {
  const refs = useResolved({ level: 'frame', id });
  const plain = useF(id, (f) => !!f.stage && !f.stage.n);
  const there = useF(id, (f) => Object.keys(f.stage?.who ?? {}), shallow);
  return useMemo(() => {
    const seen = refs.filter((r) => r.views[0]?.i);
    const people = seen.some((r) => r.asset.t === 'Character');
    const figures = people || seen.some((r) => r.asset.t === 'Prop' && there?.includes(r.asset.id));
    const placed = !plain && seen.some((r) => r.asset.t === 'Background');
    const room = roomOf(seen.find((r) => r.asset.t === 'Background')?.state);
    const offered = frameModels((models ?? []) as Offer[], { inPlace: placed, figures, around: !!room && closedRoom(room.geo) });
    const only = offered.some((m) => m.off) ? offered.filter((m) => !m.off).map((m) => m.id) : undefined;
    return { only, over: placed && figures };
  }, [refs, plain, there, models]);
}
