/** The whole film: the finished film if there is one, what it uses, and the notes of every department. The format is in the header. */
import { fileSrc } from '../../api/files';
import { SectionHeader } from '../../components/molecules';
import { LinkedAssets, NotesPanel } from '../../components/organisms';
import { useFilm } from '../../state';

const AT = { level: 'film' } as const;

export function FilmScreen() {
  const filmId = useFilm((s) => s.id ?? '');
  // the finished film: the file the film was last joined into
  const finished = useFilm((s) => (typeof s.project.film.last === 'string' ? s.project.film.last : undefined));
  return (
    <div className="tw:mx-auto tw:max-w-520 tw:p-16">
      {finished && (
        <section className="tw:mb-16">
          <SectionHeader title="Finished film" />
          <video className="tw:w-full tw:rounded-md" controls src={fileSrc(filmId, finished)} />
        </section>
      )}
      <LinkedAssets at={AT} className="tw:mb-16" />
      <NotesPanel at={AT} label="Notes" />
    </div>
  );
}
