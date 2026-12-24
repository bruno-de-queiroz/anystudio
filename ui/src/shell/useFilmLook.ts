/** The page's title, and the shape of its pictures from the film's format, as shape() in app.js. */
import { useEffect } from 'react';
import { formatOf } from '../model';
import { useFilm } from '../state';

export function useFilmLook() {
  const name = useFilm((s) => s.project.name);
  const format = useFilm((s) => s.project.film.format);
  useEffect(() => void (document.title = name || 'AnyStudio'), [name]);
  useEffect(() => {
    const [width, height] = formatOf(format).size;
    const ratio = width / height;
    const card = ratio >= 1.3 ? 224 : ratio >= 0.95 ? 190 : 164;
    const root = document.documentElement.style;
    root.setProperty('--ar', String(ratio));
    root.setProperty('--cw', `${card}px`);
    root.setProperty('--ch', `${Math.round(card / ratio)}px`);
  }, [format]);
}
