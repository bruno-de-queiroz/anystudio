import { useQuery } from '@tanstack/react-query';
import { modelsQuery } from '../../api';
import type { GenerateModel } from '../../components';

const ONLY: GenerateModel[] = [{ id: 'qwen', name: 'Qwen Image 2.1' }];

export function useModels(): GenerateModel[] {
  const { data } = useQuery({ ...modelsQuery(), select: (list) => list.map((m) => ({ id: m.id, name: m.name, poses: m.posed })) });
  return data?.length ? data : ONLY;
}
