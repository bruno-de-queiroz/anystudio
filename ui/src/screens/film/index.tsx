/** The whole film: its format, the finished film if there is one, what it uses, and the notes of every department. */
import { fileSrc } from '../../api';
import { SectionHeader } from '../../components/molecules';
import { LinkedAssets, NotesPanel } from '../../components/organisms';
import { useFilm, useSelectionActions } from '../../state';
import { FormatField } from './FormatField';

const AT = { level: 'film' } as const;

export function FilmScreen() {
  const filmId = useFilm((s) => s.id ?? '');
  // the finished film: the file the film was last joined into
  const finished = useFilm((s) => (typeof s.project.film.last === 'string' ? s.project.film.last : undefined));
  const select = useSelectionActions();
  return (
    <div className="tw:mx-auto tw:max-w-520 tw:p-16">
      <h2 className="tw:m-0 tw:mb-16 tw:text-lg tw:font-bold">Whole film</h2>
      <FormatField />
      {finished && (
        <section className="tw:mb-16">
          <SectionHeader title="Finished film" />
          <video className="tw:w-full tw:rounded-md" controls src={fileSrc(filmId, finished)} />
        </section>
      )}
      <LinkedAssets at={AT} onOpen={(asset) => select.openAsset(asset)} className="tw:mb-16" />
      <NotesPanel at={AT} />
    </div>
  );
}
