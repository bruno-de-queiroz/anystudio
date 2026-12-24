import { Select } from '../../components/atoms';
import { Fact, SectionHeader } from '../../components/molecules';
import { FORMATS, formatLabel, formatSize } from '../../model';
import { useFilm, useFilmActions } from '../../state';

const OPTIONS = Object.keys(FORMATS).map((value) => ({ value, label: formatLabel(value) }));

/** The shape of every picture and clip of the film. */
export function FormatField() {
  const film = useFilmActions();
  const format = useFilm((s) => String(s.project.film.format ?? '16:9'));
  return (
    <section className="tw:mb-16">
      <SectionHeader title="Format" htmlFor="format" />
      <Select id="format" data-format="" options={OPTIONS} value={format} onChange={(v) => film.editFilm({ format: v })} />
      <small className="tw:mt-6 tw:block tw:text-xs tw:text-dim">Every frame, camera view and clip uses this shape.</small>
      <div className="tw:mt-8">
        <Fact label="Size" value={formatSize(format)} />
      </div>
    </section>
  );
}
