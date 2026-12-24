import { useMemo } from 'react';
import type { PickerPicture } from '../components';
import { projectPictures } from '../model';
import { shallow, useFilm } from '../state';
import { useFiles } from './library/files';

export function useProjectPictures(): PickerPicture[] {
  const pictures = useFilm((s) => projectPictures(s.project), shallow);
  const assets = useFilm((s) => s.project.assets);
  const { src } = useFiles();
  return useMemo(() => {
    const names = new Map(assets.flatMap((a) => a.states.flatMap((s) => s.views.map((v) => [v.i, a.n] as const))));
    return pictures.map((i) => ({ id: i, name: names.get(i) ?? (i.startsWith('data:') ? 'Picture' : i.split('/').at(-1)!), image: src(i) }));
  }, [pictures, assets, src]);
}
