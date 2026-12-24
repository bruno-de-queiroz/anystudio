/* The text of the picture. It draws itself only: nothing around it reads the words. */
import { memo, useMemo, useState } from 'react';
import { Button, TextAreaField } from '../../components';
import { useMake } from '../../make';
import { useFilm, useFilmActions } from '../../state';
import { useEditFrame, useF } from './data';

const ASK_LIMIT = 500;
const sentence = (t: string) => t.trim().replace(/[.\s]*$/, '.');

/** Read only while it is open. */
const Received = ({ id }: { id: number }) => {
  const make = useMake();
  const project = useFilm((s) => s.project);
  // the app words it from the film as it is now
  const words = useMemo(() => (project ? make.words({ frame: id }) : ''), [make, project, id]);
  return <div className="tw:mt-8 tw:mb-0 tw:text-sm tw:whitespace-pre-wrap tw:text-dim">{words}</div>;
};

export const PromptForm = memo(function PromptForm({ id }: { id: number }) {
  const ask = useF(id, (f) => f.ask ?? '') ?? '';
  const written = useF(id, (f) => !!(f.script || f.action));
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const [open, setOpen] = useState(false);
  return (
    <div className="tw:grid tw:gap-14">
      <div>
        {written && (
          <Button
            variant="link"
            className="tw:float-right"
            data-a="useScript"
            onClick={() => edit((f) => ({ ask: [f.script, f.action].filter(Boolean).map((t) => sentence(t!)).join(' ').slice(0, ASK_LIMIT) }))}
          >
            Use the script
          </Button>
        )}
        <TextAreaField
          label="What the picture shows"
          maxLength={ASK_LIMIT}
          placeholder="Who is in it, what they are doing, how it is framed"
          className="tw:min-h-66!"
          value={ask}
          onChange={(v) => edit(() => ({ ask: v }), 'ask')}
          onBlur={film.endStep}
          data-gp=""
        />
      </div>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="tw:cursor-pointer">What the image model receives</summary>
        {open && <Received id={id} />}
      </details>
    </div>
  );
});
