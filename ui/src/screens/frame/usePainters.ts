import { useMemo } from 'react';
import type { ModelInfo } from '../../api';
import { frameModels, type ModelInfo as Offer } from '../../lib/prompts/picture/models';
import { shallow, useResolved } from '../../state';
import { useF } from './data';

/** only: the models that can follow the figures of this frame in their place, nothing when any model will do. over: Qwen paints over the figures. */
export function usePainters(id: number, models: ModelInfo[] | undefined): { only?: string[]; over: boolean } {
  const refs = useResolved({ level: 'frame', id });
  const plain = useF(id, (f) => !!f.stage && !f.stage.n);
  const there = useF(id, (f) => Object.keys(f.stage?.who ?? {}), shallow);
  return useMemo(() => {
    const seen = refs.filter((r) => r.views[0]?.i);
    const people = seen.filter((r) => r.asset.t === 'Character').length;
    const figures = people > 0 || seen.some((r) => r.asset.t === 'Prop' && there?.includes(r.asset.id));
    const placed = !plain && seen.some((r) => r.asset.t === 'Background');
    const offered = frameModels((models ?? []) as Offer[], { inPlace: placed, characters: people, figures });
    const only = offered.some((m) => m.off) ? offered.filter((m) => !m.off).map((m) => m.id) : undefined;
    return { only, over: placed && figures };
  }, [refs, plain, there, models]);
}
