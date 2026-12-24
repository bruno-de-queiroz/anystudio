import { viewUrl } from '../../api';
import { Field, SectionHeader, Select } from '../../components';
import { LevelSheet, LinkedAssets, NotesPanel } from '../../components/organisms';
import { DEFAULT_FORMAT, formatLabel, FORMATS } from '../../model';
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
      <Field label="Format" note={<span className="tw:mt-6 tw:block">Every frame, camera view and clip uses this shape.</span>}>
        <Select aria-label="Format" options={OPTIONS} value={format} onChange={(v) => editFilm({ format: v })} data-a="fmt" />
      </Field>
    </div>
  );
}

function Finished() {
  const last = useFilm(lastFilm);
  if (!last) return null;
  return (
    <section data-finished="">
      <SectionHeader title="Finished film" />
      <video className="tw:w-full tw:rounded-md" controls src={viewUrl(last)} />
    </section>
  );
}

export function FilmScreen() {
  return (
    <LevelSheet
      flow={<FlowPanel />}
      left={
        <>
          <Format />
          <LinkedAssets at={AT} />
          <Finished />
        </>
      }
      right={<NotesPanel at={AT} label="Role" />}
    />
  );
}
