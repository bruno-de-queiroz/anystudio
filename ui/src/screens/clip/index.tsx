import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { lorasQuery, deleteFiles } from '../../api';
import { Badge, Button, ConfirmDialog, GeneratePanel, IconButton, JobProgress, PictureStage, Segmented, TransitionDialog, type GenerateValues } from '../../components';
import { MAX_SECONDS } from '../../lib/prompts/clip';
import { useMake } from '../../make';
import { seedOfFilm } from '../../model';
import type { LoraSetting } from '../../model/schema';
import { saysJob, shallow, useFileSrc, useFilm, useFilmActions, useFilmStore, useFrameJob, useOverlayActions } from '../../state';
import { Ends } from './Ends';
import { H3, keptLoras, shownLoras, SPEED_LORA } from './loras';
import { clipSays, clipStateOf } from './state';

export interface ClipScreenProps {
  frame: number;
  continueClip?: (frame: number) => Promise<void>;
  changeEnd?: (frame: number) => Promise<void>;
}

const NONE: LoraSetting[] = [];

export function ClipScreen({ frame, continueClip, changeEnd }: ClipScreenProps) {
  const st = useFilm((s) => clipStateOf(s.project, frame), shallow);
  const filmId = useFilm((s) => s.id);
  const kept = useFilm((s) => (s.project.film.loras as Record<string, LoraSetting[]> | undefined)?.h3 ?? NONE);
  const faces = useFilm((s) => !(s.project.film as { noFaces?: boolean }).noFaces);
  const seed = useFilm((s) => seedOfFilm(s.project.film));
  const random = useFilm((s) => !!s.project.film.random);
  const src = useFileSrc();
  const store = useFilmStore();
  const actions = useFilmActions();
  const make = useMake();
  const { fail } = useOverlayActions();
  const { data: files } = useQuery(lorasQuery());
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [ask, setAsk] = useState<'del' | 'trans' | null>(null);
  const [pressed, setPressed] = useState(false);

  const one = !st || st.count === 1;
  const pv = !st || (one ? !(st.q === 'Final' && st.full) : (chosen ?? !st.full));
  const file = pv ? st?.preview : st?.full;
  const job = useFrameJob(frame, one ? 'clip' : pv ? 'pv' : 'film', st?.start);
  if (!st) return null;
  const draft = st.q === 'Draft';
  const range = `Frames ${st.first} to ${st.first + st.count - 1}`;
  const values: GenerateValues = { model: H3.id, mp: 1, seed, random, layout: 'single', lifelike: false, faces, control: 1, loras: { h3: shownLoras(kept, draft) } };

  const change = (v: GenerateValues) => {
    const next = keptLoras(v.loras.h3 ?? [], kept, draft);
    const fields: Record<string, unknown> = {};
    if (v.seed !== seed || v.random !== random) actions.result((p) => ({ ...p, film: { ...p.film, seed: v.seed, random: v.random || undefined } }));
    if (JSON.stringify(shownLoras(next, draft)) !== JSON.stringify(shownLoras(kept, draft)))
      fields.loras = { ...(store.get().project.film.loras as object | undefined), h3: next };
    if (v.faces !== faces) fields.noFaces = !v.faces;
    if (Object.keys(fields).length) actions.editFilm(fields, { merge: 'clip-knobs' });
  };

  const counted = (key: string) => {
    const takes = (store.get().project.film as { takes?: Record<string, number> }).takes ?? {};
    actions.editFilm({ takes: { ...takes, [key]: (takes[key] ?? 0) + 1 } });
  };
  const run = (preview: boolean, v: GenerateValues, again: boolean) => {
    setPressed(true);
    if (again) counted(preview ? st.pvTake : st.take);
    (preview ? make.preview(frame, v) : make.clip(st.start, v)).catch(fail);
  };

  const remove = async () => {
    setAsk(null);
    if (!file || !filmId) return;
    const renders = Object.fromEntries(
      Object.entries((store.get().project.film.renders ?? {}) as Record<string, string>).filter(([, x]) => x !== file),
    );
    try {
      actions.editFilm({ renders });
      await deleteFiles(filmId, [file]);
    } catch (e) {
      fail(e);
    }
  };

  const tooLong = pv && st.dur > MAX_SECONDS;
  const goOn = continueClip && file && !job && !st.hasEnd && !st.joined && (pv || st.last);

  return (
    <div className="tw:mb-18 tw:grid tw:gap-10" data-clip={frame}>
      {!one && (
        <Segmented
          label="What to play"
          className="tw:my-0! tw:grid-cols-2!"
          value={pv ? 'frame' : 'clip'}
          onChange={(v) => setChosen(v === 'frame')}
          segments={[{ id: 'frame', label: 'This frame' }, { id: 'clip', label: range }]}
        />
      )}
      <PictureStage note={file || job ? undefined : pv ? 'No preview yet' : 'Not rendered yet'} busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}>
        {file && (
          <video className="tw:absolute tw:inset-0 tw:size-full tw:object-contain" controls loop autoPlay={pv && pressed} src={src(file)} />
        )}
      </PictureStage>
      <div className="tw:flex tw:items-center tw:gap-8">
        <small className="tw:flex-1 tw:text-xs tw:text-dim">{clipSays(st, pv, file)}</small>
        {st.stale && <Badge tone="old">Out of date</Badge>}
        {file && <IconButton icon="trash" label="Delete clip" data-a="delClip" onClick={() => setAsk('del')} />}
      </div>
      <GeneratePanel
        key={`${frame}:${pv}:${st.q}`}
        seedTip="All pictures and clips of this film are made with it. The same clip again gets the next number."
        inline
        type="Clip"
        models={[H3]}
        size={[16, 9]}
        values={values}
        onChange={change}
        quality={{
          value: st.q,
          options: [{ value: 'Draft', label: `Draft, ${st.draftSize}` }, { value: 'Final', label: `Final, ${st.finalSize}` }],
          onChange: (q) => actions.editFilm({ q }),
        }}
        action={pv ? (file ? 'pvTake' : 'preview') : file ? 'take' : 'rend'}
        again={!!file}
        disabled={!!job || tooLong}
        onGenerate={(v) => run(pv, v, !!file)}
        loraChoices={files?.files}
        loraInfo={{ [SPEED_LORA]: { label: 'Speed', role: 'speed' } }}
        extra={
          <>
            {job && <Button data-a="stop" onClick={() => make.stop(job.uid).catch(fail)}>Stop</Button>}
            {!job && one && st.q === 'Final' && !st.full && (
              <Button data-a="rend" onClick={() => run(false, values, false)}>Render in Final</Button>
            )}
            {goOn && (
              <Button icon="join" data-a="goOn" title="Rebuilds the last picture, ends this frame on it, and starts a new frame from it" onClick={() => continueClip(frame).catch(fail)}>
                Continue in a new frame
              </Button>
            )}
          </>
        }
      />
      {st.endImg && <Ends frame={frame} state={st} file={file} busy={!!job} changeEnd={changeEnd} onTransition={() => setAsk('trans')} />}
      {st.goes !== undefined && !st.nextStarts && (
        <Button className="tw:justify-self-start" icon={st.goes === 'Hard cut' ? 'cut' : 'join'} title={st.goes} onClick={() => setAsk('trans')} data-a="trans">
          <span className="tw:truncate">{st.goes === 'Hard cut' ? 'Cut' : st.goes}</span>
        </Button>
      )}
      {ask === 'trans' && <TransitionDialog frame={frame} onClose={() => setAsk(null)} />}
      {ask === 'del' && (
        <ConfirmDialog open title="Delete this clip?" action="Delete clip" danger onConfirm={remove} onCancel={() => setAsk(null)}>
          The file leaves the project folder. It can't be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}
