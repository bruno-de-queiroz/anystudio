import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { lorasQuery, modelsQuery } from '../../api/queries';
import type { GenerateModel } from '../../components';
import { FRAMES_ONLY, loraPanel } from '../../model';

const ONLY: GenerateModel[] = [{ id: 'qwen', name: 'Qwen Image 2.1' }];

export function useModels(): GenerateModel[] {
  const { data } = useQuery({ ...modelsQuery(), select: (list) => list.filter((m) => m.id !== FRAMES_ONLY).map((m) => ({ id: m.id, name: m.name, poses: m.posed })) });
  return data?.length ? data : ONLY;
}

export function useLoras() {
  const { data } = useQuery(lorasQuery());
  return useMemo(() => loraPanel(data), [data]);
}
