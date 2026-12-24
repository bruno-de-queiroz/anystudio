import { useMemo } from 'react';
import type { ModelInfo } from '../../api';
import { shallow, useResolved } from '../../state';
import { useF } from './data';

const H3_PEOPLE = 8;

/** The models that can follow the figures of this frame in their place. Nothing when any model will do. */
export function usePainters(id: number, models: ModelInfo[] | undefined): string[] | undefined {
  const refs = useResolved({ level: 'frame', id });
  const plain = useF(id, (f) => !!f.stage && !f.stage.n);
  const there = useF(id, (f) => Object.keys(f.stage?.who ?? {}), shallow);
  return useMemo(() => {
    const seen = refs.filter((r) => r.views[0]?.i);
    const people = seen.filter((r) => r.asset.t === 'Character').length;
    const figures = people > 0 || seen.some((r) => r.asset.t === 'Prop' && there?.includes(r.asset.id));
    const placed = !plain && seen.some((r) => r.asset.t === 'Background');
    if (!placed || !figures || !models?.find((m) => m.id === 'qwen')?.posed) return undefined;
    return models.filter((m) => m.posed && (m.id !== 'pimage' || (people > 0 && people <= H3_PEOPLE))).map((m) => m.id);
  }, [refs, plain, there, models]);
}
