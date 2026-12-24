/** The clip of one frame: its preview or its clip, the make form, and deleting the file. The one clip panel of the app. */
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Badge, Button, ConfirmDialog, GeneratePanel, IconButton, JobProgress, Segmented, TransitionDialog, type GenerateValues } from '../../components';
import { deleteFiles, fileUrl, modelsQuery } from '../../api';
import { MAX_SEED } from '../../model';
import { useMake } from '../../make';
import { saysJob, shallow, useFilm, useFilmActions, useFilmStore, useFrameJob, useOverlayActions } from '../../state';
import { clipStateOf } from './state';

export function ClipScreen({ frame }: { frame: number }) {
  const st = useFilm((s) => clipStateOf(s.project, frame), shallow);
  const filmId = useFilm((s) => s.id);
  const store = useFilmStore();
  const actions = useFilmActions();
  const make = useMake();
  const { fail } = useOverlayActions();
  const { data: models = NO_MODELS } = useQuery(modelsQuery());
  const choices = useMemo(() => models.map((m) => ({ id: m.id, name: m.name, poses: m.posed })), [models]);
  const [thisFrame, setThisFrame] = useState(true);
  const [asking, setAsking] = useState(false);
  const [transition, setTransition] = useState(false);

  const only = !st || st.count === 1 || thisFrame;
  const file = only ? st?.preview : st?.full;
  const job = useFrameJob(frame, only ? 'pv' : 'film', st?.start);
  // the seed of the next take, kept inside what the form takes
  const values = useMemo<GenerateValues>(
    () => ({ model: choices[0]?.id ?? '', mp: 1, seed: (st?.seed ?? 0) % (MAX_SEED + 1), layout: 'single', lifelike: false, faces: false, control: 1, loras: {} }),
    [choices, st?.seed],
  );
  if (!st) return null;

  // the file leaves the film's renders first, then the folder
  const remove = async () => {
    setAsking(false);
    if (!file || !filmId) return;
    const renders = Object.fromEntries(
      Object.entries((store.get().project.film.renders ?? {}) as Record<string, string>).filter(([, v]) => v !== file),
    );
    try {
      actions.editFilm({ renders });
      await deleteFiles(filmId, [file]);
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="tw:grid tw:gap-10" data-clip={frame}>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-10">
        {st.count > 1 && (
          <Segmented
            label="What to play"
            value={thisFrame ? 'frame' : 'clip'}
            onChange={(v) => setThisFrame(v === 'frame')}
            segments={[
              { id: 'frame', label: 'This frame' },
              { id: 'clip', label: `Frames ${st.first} to ${st.first + st.count - 1}` },
            ]}
          />
        )}
        {st.stale && <Badge tone="old">Out of date</Badge>}
      </div>
      <span className="tw:relative tw:block tw:aspect-video tw:overflow-hidden tw:rounded-md tw:bg-picture">
        {file && filmId ? (
          <video className="tw:size-full" controls loop src={fileUrl(filmId, file)} />
        ) : (
          <span className="tw:absolute tw:inset-0 tw:grid tw:place-items-center tw:text-dim">
            {job ? '' : only ? 'No preview yet' : 'Not rendered yet'}
          </span>
        )}
        {job && <JobProgress uid={job.uid} says={saysJob(job)} />}
      </span>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
        {job ? (
          <Button onClick={() => make.stop(job.uid).catch(fail)} data-a="stop">Stop</Button>
        ) : (
          <Button
            variant={file ? undefined : 'go'}
            icon={file ? 'again' : 'play'}
            onClick={() => (only ? make.preview(frame) : make.clip(st.start)).catch(fail)}
            data-a={only ? 'preview' : 'rend'}
          >
            {only ? (file ? 'Preview again' : 'Preview') : file ? 'Make another take' : 'Render this clip'}
          </Button>
        )}
        {file && <IconButton icon="trash" label="Delete clip" data-a="delClip" onClick={() => setAsking(true)} />}
      </div>
      <GeneratePanel
        key={`${frame}:${choices.length}`}
        type="Clip"
        models={choices}
        size={[16, 9]}
        values={values}
        label="Make clip"
        disabled={!!job}
        onGenerate={(v) => void make.clip(st.start, v).catch(fail)}
      />
      {st.goes !== undefined && (
        <Button className="tw:justify-self-start" icon={st.goes === 'Hard cut' ? 'cut' : 'join'} title={st.goes} onClick={() => setTransition(true)} data-a="trans">
          <span className="tw:truncate">{st.goes === 'Hard cut' ? 'Cut' : st.goes}</span>
        </Button>
      )}
      {transition && <TransitionDialog frame={frame} onClose={() => setTransition(false)} />}
      {asking && (
        <ConfirmDialog open title="Delete this clip?" action="Delete clip" danger onConfirm={remove} onCancel={() => setAsking(false)}>
          The file leaves the project folder. It can't be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}

const NO_MODELS: never[] = [];
