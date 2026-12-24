import { useState } from 'react';
import { Button, TransitionDialog } from '../../components';
import { filmEffectAfter } from '../../lib/flow';
import { useFilm } from '../../state';
import { filmOf, gapLabel } from '../timeline/flow';

export function TransitionButton({ frame, scene, small }: { frame: number; scene: number; small?: boolean }) {
  const label = useFilm((s) => gapLabel(s.project, frame) ?? '');
  const joined = useFilm((s) => {
    const film = filmOf(s.project);
    const f = film.frames.find((x) => x.id === frame);
    return !!f && !!(film.joins[frame] || filmEffectAfter(film, f));
  });
  const [open, setOpen] = useState(false);
  const says = `To the next scene: ${label}`;
  return (
    <>
      <Button
        icon={joined ? 'join' : 'cut'}
        small={small}
        className={joined ? 'tw:text-acc!' : undefined}
        title={small ? says : undefined}
        aria-label={small ? `From scene ${scene} to the next: ${label}` : undefined}
        onClick={() => setOpen(true)}
        data-a="trans"
        data-id={frame}
      >
        {small ? null : label}
      </Button>
      {open && <TransitionDialog frame={frame} onClose={() => setOpen(false)} />}
    </>
  );
}
