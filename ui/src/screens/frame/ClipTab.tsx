/* The clip of this frame: preview, render, continue, and how it goes on to the next one. */
import { memo, useMemo, useState } from 'react';
import { Button, flowData, IconButton, JobProgress, Segmented, TransitionDialog } from '../../components';
import { clipsOf, isLastOfScene, sumSeconds, transitionLabel } from '../../lib/flow';
import { useMake } from '../../make';
import { saysJob, shallow, useFileSrc, useFilm, useFilmActions, useFrameJob, useOverlayActions } from '../../state';
import { useEditFrame, useF, type FrameData } from './data';
import { useMore, type ClipInfo } from './more';
import { NextPanel } from './NextPanel';

/** The longest clip H3 makes at once. */
const MAX_SECONDS = 15;

export const ClipTab = memo(function ClipTab({ id }: { id: number }) {
  const next = useF(id, (f) => !!f.next);
  return next ? <NextPanel id={id} /> : <Clip id={id} />;
});

function Clip({ id }: { id: number }) {
  const src = useFileSrc();
  const make = useMake();
  const more = useMore();
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const { fail, toast } = useOverlayActions();
  const project = useFilm((s) => s.project);
  const info: ClipInfo = useMemo(() => more.clipInfo?.(project, id) ?? {}, [more, project, id]);
  const data = useMemo(() => flowData(project), [project]);
  const f = data.frames.find((x) => x.id === id)!;
  const all = clipsOf(data);
  const clip = all.find((c) => c.includes(f))!;
  const at = data.frames.indexOf(f);
  const end = useF(id, (x) => x.end, shallow);
  const following = project.frames[at + 1] as FrameData | undefined;
  const join = (project.trans as Record<number, unknown> | undefined)?.[id];
  const [one, setOne] = useState(true);
  const [transition, setTransition] = useState(false);
  const only = clip.length === 1 || one;
  const file = only ? info.preview : info.full;
  const job = useFrameJob(id, only ? 'pv' : 'film', clip[0]!.id);
  const first = data.frames.indexOf(clip[0]!) + 1;
  const range = `Frames ${first} to ${first + clip.length - 1}`;
  const goes = transitionLabel(data, f);
  const endImg = join && following?.img ? following.img : end?.i;

  const says = only
    ? file
      ? `The clip of this frame, ${f.dur} s. The film uses this one.`
      : `Makes the clip of this frame, ${f.dur} s. The film uses it too.`
    : `${range} are one clip, ${sumSeconds(clip)} s in the film.`;
  const start = () => (only ? make.preview(id) : make.clip(clip[0]!.id)).catch(fail);

  return (
    <div className="tw:grid tw:gap-10">
      {clip.length > 1 && (
        <Segmented
          label="What to play"
          value={one ? 'frame' : 'clip'}
          onChange={(v) => setOne(v === 'frame')}
          segments={[{ id: 'frame', label: 'This frame' }, { id: 'clip', label: range }]}
        />
      )}
      <span className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:overflow-hidden tw:rounded-md tw:bg-picture">
        {file ? (
          <video className="tw:size-full" controls loop src={src(file)} />
        ) : (
          <span className="tw:absolute tw:inset-0 tw:grid tw:place-items-center tw:text-dim">{job ? '' : only ? 'No preview yet' : 'Not rendered yet'}</span>
        )}
        {job && <JobProgress uid={job.uid} says={saysJob(job)} />}
      </span>
      <small className="tw:text-xs tw:text-dim">{says}</small>
      <div className="tw:flex tw:flex-wrap tw:gap-8">
        {job ? (
          <Button onClick={() => make.stop(job.uid).catch(fail)} data-a="stop">
            Stop
          </Button>
        ) : (
          <Button variant={file ? undefined : 'go'} icon={file ? 'again' : 'play'} disabled={only && (f.dur ?? 3) > MAX_SECONDS} onClick={start} data-a={only ? 'preview' : 'rend'}>
            {only ? (file ? 'Preview again' : 'Preview') : file ? 'Make another take' : 'Render this clip'}
          </Button>
        )}
        {more.continueClip && file && !job && !end && !join && (only || clip.at(-1) === f) && (
          <Button icon="join" title="Rebuilds the last picture, ends this frame on it, and starts a new frame from it" onClick={() => more.continueClip!(id).catch(fail)} data-a="goOn">
            Continue in a new frame
          </Button>
        )}
      </div>
      {endImg && (
        <div className="tw:flex tw:items-center tw:gap-10" data-ends="">
          <img className="tw:w-96 tw:rounded-sm" src={src(endImg)} alt="End picture" />
          <span className="tw:flex-1">
            <b className="tw:block">Ends on this picture</b>
            <small className="tw:text-xs tw:text-dim">{following && join ? `Frame ${at + 2} starts on it.` : 'Not in the clip yet. Make the clip again to end on it.'}</small>
          </span>
          {more.changeEnd && end?.i === endImg && (
            <Button disabled={!!job} onClick={() => more.changeEnd!(id).catch(fail)} data-a="nextRe">
              Change
            </Button>
          )}
          {!join && end && (
            <IconButton
              icon="x"
              label="Remove the end picture"
              data-a="noEnd"
              onClick={() => {
                const change = edit(() => ({ end: undefined }));
                toast({ text: 'End picture removed', undo: () => film.undoStep(change?.step) });
              }}
            />
          )}
        </div>
      )}
      {following && (
        <Button className="tw:justify-self-start" icon={join || goes !== 'Hard cut' ? 'join' : 'cut'} title={goes} aria-label={`${isLastOfScene(data, f) ? 'To the next scene' : 'Transition'}: ${goes}`} onClick={() => setTransition(true)} data-a="trans">
          <span className="tw:truncate">{goes === 'Hard cut' ? 'Cut' : goes}</span>
        </Button>
      )}
      {transition && <TransitionDialog frame={id} onClose={() => setTransition(false)} />}
    </div>
  );
}
