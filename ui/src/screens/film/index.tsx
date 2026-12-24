import { viewUrl } from '../../api';
import { Field, SectionHeader, Select } from '../../components';
import { Columns, LinkedAssets, NotesPanel } from '../../components/organisms';
import { DEFAULT_FORMAT, formatLabel, FORMATS } from '../../model';
import { useAskAgain } from '../../make/useAskAgain';
import { lastFilm } from '../../shell/Header';
import { useFilm, useFilmActions } from '../../state';
import { FlowPanel } from '../flow';

const AT = { level: 'film' } as const;
const OPTIONS = Object.keys(FORMATS).map((value) => ({ value, label: formatLabel(value) }));

function Format() {
  const format = useFilm((s) => (typeof s.project.film.format === 'string' ? s.project.film.format : DEFAULT_FORMAT));
  const { editFilm } = useFilmActions();
  return (
    <div className="tw:mb-20">
      <Field label="Format">
        <Select aria-label="Format" options={OPTIONS} value={format} onChange={(v) => editFilm({ format: v })} data-a="fmt" />
      </Field>
    </div>
  );
}

function Finished() {
  const last = useFilm(lastFilm);
  if (!last) return null;
  return (
    <section className="tw:mb-14" data-finished="">
      <SectionHeader title="Finished film" />
      <video className="tw:w-full tw:rounded-md" controls src={viewUrl(last)} />
    </section>
  );
}

export function FilmScreen() {
  const askAgain = useAskAgain();
  return (
    <Columns
      main={<FlowPanel />}
      middle={
        <>
          <Format />
          <Finished />
          <LinkedAssets at={AT} />
        </>
      }
      side={<NotesPanel at={AT} label="Notes" onChanged={askAgain} />}
    />
  );
}
