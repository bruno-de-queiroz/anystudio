/* What the video model gets for the clip of this frame, and how much of it there may be. */
import { memo, useMemo, useState } from 'react';
import { useFilm } from '../../state';
import { useMore } from './more';

const CAP = 7000;
const IMAGES = 9;
const SOUNDS = 3;

export const H3Receives = memo(function H3Receives({ id }: { id: number }) {
  const { clipInfo } = useMore();
  if (!clipInfo) return null;
  return <Received id={id} />;
});

function Received({ id }: { id: number }) {
  const clipInfo = useMore().clipInfo!;
  const project = useFilm((s) => s.project);
  const info = useMemo(() => clipInfo(project, id), [clipInfo, project, id]);
  const [open, setOpen] = useState(false);
  const n = info.words?.length ?? 0;
  const over = n > CAP;
  const many = (info.images ?? 0) > IMAGES || (info.sounds ?? 0) > SOUNDS;
  return (
    <div className="tw:mt-14 tw:border-t tw:border-line tw:pt-12 tw:text-sm tw:text-dim">
      <div className="tw:flex tw:justify-between">
        <span>Prompt for this clip</span>
        <span className={over ? 'tw:text-bad' : undefined}>
          {n.toLocaleString('en')} of {CAP.toLocaleString('en')}
        </span>
      </div>
      <div className="tw:my-5 tw:h-5 tw:overflow-hidden tw:rounded-sm tw:bg-line">
        <i className={over ? 'tw:block tw:h-full tw:bg-bad' : 'tw:block tw:h-full tw:bg-acc'} style={{ width: `${Math.min(100, (n / CAP) * 100)}%` }} />
      </div>
      {over && <p className="tw:text-bad">Too long for H3. Shorten a note, or cut this clip in two.</p>}
      <div className="tw:flex tw:justify-between">
        <span>References sent</span>
        <span className={many ? 'tw:text-bad' : undefined}>
          {info.images ?? 0} of {IMAGES} images, {info.sounds ?? 0} of {SOUNDS} sounds
        </span>
      </div>
      <details className="tw:mt-12" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="tw:cursor-pointer tw:text-ink">What H3 receives</summary>
        {open && <div className="tw:mt-8 tw:whitespace-pre-wrap">{info.words}</div>}
      </details>
    </div>
  );
}
