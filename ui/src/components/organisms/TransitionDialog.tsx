/* How a frame goes to the next one, as trn() in app.js and trnScene() in flow.js. */
import { useState } from 'react';
import { applyTransition, FX_CHOICES, joinSpan, MAX_FX_SECONDS, MIN_TRANSITION_SECONDS, nextSceneNumber, type FilmData, type Joins } from '../../lib/flow';
import type { Project } from '../../model';
import { useFilm, useFilmActions } from '../../state/FilmProvider';
import { Button, Dialog, TextArea } from '../atoms';
import { Field, NumberField, Segmented } from '../molecules';

/** The longest clip H3 makes at once. */
const MAX_CLIP_SECONDS = 15;
const GO = 'Continues without a cut';
const IDEAS = [GO, 'Dissolve', 'Match cut on movement', 'Whip pan', 'Ink bleed', 'Camera moves around her', 'Fade through black'];
/* between scenes, a dissolve and a fade are film effects */
const SCENE_IDEAS = IDEAS.filter((x) => x !== 'Dissolve' && x !== 'Fade through black');

export const flowData = (p: Project): FilmData => ({
  frames: p.frames as unknown as FilmData['frames'],
  scenes: p.scenes as unknown as FilmData['scenes'],
  joins: (p.trans ?? {}) as Joins,
  rendered: () => undefined,
});

export function TransitionDialog({ frame, onClose }: { frame: number; onClose: () => void }) {
  const film = useFilmActions();
  const project = useFilm((s) => s.project);
  const data = flowData(project);
  const f = data.frames.find((x) => x.id === frame)!;
  const n = data.frames.indexOf(f) + 1;
  const join = data.joins[frame];
  const effect = data.scenes.find((s) => s.id === f.sc)?.out;
  const next = nextSceneNumber(data, f);
  const here = data.scenes.findIndex((s) => s.id === f.sc) + 1;
  const last = !!next;
  const [mode, setMode] = useState(!last || join ? 'h3' : 'fx');
  const [text, setText] = useState(join?.text ?? '');
  const [kind, setKind] = useState(effect?.k ?? '');
  const [len, setLen] = useState<number | ''>((!last || join ? join?.len : effect?.len) ?? 1);
  const span = last && mode === 'h3' ? joinSpan(data, f) : undefined;
  const tooLong = !!span && span.seconds > MAX_CLIP_SECONDS;

  const save = (choice: Parameters<typeof applyTransition>[2]) => {
    film.change('Transition', (p) => {
      const out = applyTransition(flowData(p), frame, choice);
      return { ...p, trans: out.joins, scenes: out.scenes as unknown as Project['scenes'] };
    });
    onClose();
  };
  const submit = () =>
    save(mode === 'h3' ? { mode: 'h3', text, len: len || 1 } : { mode: 'fx', kind, len: len || 1 });

  return (
    <Dialog open onClose={onClose} title={last ? `From scene ${here} to scene ${next}` : `Between frame ${n} and ${n + 1}`} data-transition="">
      {last && (
        <Segmented label="Transition" value={mode} onChange={setMode} segments={[{ id: 'fx', label: 'Film effect' }, { id: 'h3', label: 'Made by H3' }]} />
      )}
      <div className="tw:grid tw:gap-10">
        {mode === 'h3' ? (
          <>
            <Field label={last ? 'How does it get to the next scene?' : 'How does it get to the next frame?'}>
              <TextArea maxLength={300} value={text} placeholder={last ? 'For example: match cut on movement' : 'Leave empty for a hard cut'} onChange={(e) => setText(e.target.value)} />
            </Field>
            <div className="tw:flex tw:flex-wrap tw:gap-6">
              {(last ? SCENE_IDEAS : IDEAS).map((x) => (
                <Button small key={x} onClick={() => setText(x)} data-pre={x}>{x}</Button>
              ))}
            </div>
          </>
        ) : (
          <Segmented label="Film effect" look="lens" value={kind} onChange={setKind} segments={FX_CHOICES.map(([id, label]) => ({ id, label }))} />
        )}
        <NumberField label="Length" unit="in seconds" min={MIN_TRANSITION_SECONDS} max={mode === 'fx' ? MAX_FX_SECONDS : MAX_CLIP_SECONDS} step={0.1} value={len} onChange={setLen} />
        {last && mode === 'fx' && (
          <p className="tw:text-dim">Made when the film is joined, so no clip is rendered again. Dissolve and wipe show both scenes at once, which makes the film that much shorter.</p>
        )}
        {span && (
          <p className={tooLong ? 'tw:text-bad' : 'tw:text-dim'}>
            Frames {span.firstFrame} to {span.lastFrame} become one clip of {span.seconds} s, which has to be rendered.
            {tooLong && ` H3 can only make ${MAX_CLIP_SECONDS} s at once. Use a film effect, or shorten the frames.`}
          </p>
        )}
      </div>
      <div className="tw:mt-16 tw:flex tw:justify-end tw:gap-8">
        {!last && join && <Button onClick={() => save({ mode: 'h3', text: '', len: 1 })} data-a="cut">Use a hard cut</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="go" disabled={tooLong} onClick={submit} data-a="settrans">Save</Button>
      </div>
    </Dialog>
  );
}
