import { queryOptions } from '@tanstack/react-query';
import { listFilms } from './films';
import { listLoras, listModels } from './models';

export const filmsQuery = () => queryOptions({ queryKey: ['films'], queryFn: listFilms });

export const modelsQuery = () => queryOptions({ queryKey: ['models'], queryFn: listModels, staleTime: Infinity });

export const lorasQuery = () => queryOptions({ queryKey: ['loras'], queryFn: listLoras, staleTime: Infinity });
