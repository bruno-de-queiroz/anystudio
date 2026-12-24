import { viewUrl } from '../../api';
import { SectionHeader } from '../../components';
import { Columns, LinkedAssets, NotesPanel } from '../../components/organisms';
import { useAskAgain } from '../../make/useAskAgain';
import { lastFilm } from '../../shell/Header';
import { useFilm } from '../../state';
import { FlowPanel } from '../flow';

const AT = { level: 'film' } as const;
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
          <Finished />
          <LinkedAssets at={AT} />
        </>
      }
      side={<NotesPanel at={AT} label="Notes" onChanged={askAgain} />}
    />
  );
}
