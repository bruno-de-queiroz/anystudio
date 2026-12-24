/** The clip of one frame: its preview or clip, the takes, and the form that makes the clip. Takes no props but the frame. */
import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Badge, Button, ConfirmDialog, GeneratePanel, IconButton, ProgressBar, Segmented, type GenerateValues } from '../../components';
import { deleteFiles, fileUrl, modelsQuery } from '../../api';
import { newSeed } from '../../model';
import { useMake } from '../../make';
import { outdatedFrames, saysJob, useFilm, useFilmActions, useFrame, useFrameJob, useOverlayActions, useProgress } from '../../state';

type Tab = 'pv' | 'clip';

const NO_MODELS: never[] = [];

export function ClipPanel({ frame }: { frame: number }) {
  const f = useFrame(frame);
  const film = useFilm((s) => s.id);
  const stale = useFilm((s) => outdatedFrames(s.project).has(frame));
  const actions = useFilmActions();
  const { fail } = useOverlayActions();
  const make = useMake();
  const { data: models = NO_MODELS } = useQuery(modelsQuery());
  const choices = useMemo(() => models.map((m) => ({ id: m.id, name: m.name, poses: m.posed })), [models]);
  const [tab, setTab] = useState<Tab>('clip');
  const [take, setTake] = useState(0);
  const [asking, setAsking] = useState(false);
  const [seed] = useState(newSeed);
  const job = useFrameJob(frame, tab === 'pv' ? 'pv' : 'film', frame);
  const bar = useRef<HTMLSpanElement>(null);
  useProgress(job?.uid, bar);
  const video = useRef<HTMLVideoElement>(null);

  const takes = (f?.takes as string[] | undefined) ?? [];
  const current = tab === 'pv' ? (f?.pv as string | undefined) : ((takes[take] ?? f?.clip) as string | undefined);
  const src = film && current ? fileUrl(film, current) : undefined;

  // the knobs start from the first model; a new frame or model list starts the panel again
  const values = useMemo<GenerateValues>(
    () => ({ model: models[0]?.id ?? '', mp: 1, seed, layout: 'single', lifelike: false, faces: false, control: 1, loras: {} }),
    [models, seed],
  );

  // a delete takes the file out of the film first, then from the folder
  const remove = async () => {
    setAsking(false);
    if (!film || !current) return;
    try {
      if (tab === 'pv') actions.editFrame(frame, { pv: undefined });
      else if (takes[take]) actions.editFrame(frame, { takes: takes.filter((_, i) => i !== take), clip: f?.clip === current ? undefined : f?.clip });
      else actions.editFrame(frame, { clip: undefined });
      await deleteFiles(film, [current]);
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-12" data-clip={frame}>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-12">
        <Segmented
          label="Clip"
          look="lens"
          segments={[
            { id: 'pv', label: 'Preview' },
            { id: 'clip', label: 'Clip' },
          ]}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />
        {tab === 'clip' && takes.length > 0 && (
          <Segmented
            label="Takes"
            look="tools"
            segments={takes.map((_, i) => ({ id: String(i), label: `Take ${i + 1}` }))}
            value={String(take)}
            onChange={(v) => setTake(Number(v))}
          />
        )}
        {stale && <Badge tone="old">Out of date</Badge>}
      </div>
      <div className="tw:relative tw:aspect-video tw:overflow-hidden tw:rounded-md tw:bg-picture">
        {src && <video ref={video} src={src} controls className="tw:size-full" />}
        {job && (
          <span ref={bar} className="tw:absolute tw:inset-0">
            <ProgressBar says={saysJob(job)} progress={0} />
          </span>
        )}
      </div>
      <div className="tw:flex tw:items-center tw:gap-8">
        {src && <Button variant="plain" small icon="play" onClick={() => void video.current?.play()}>Play</Button>}
        {src && <IconButton icon="trash" label="Delete clip" onClick={() => setAsking(true)} />}
      </div>
      <GeneratePanel
        key={`${frame}:${models.length}`}
        type="Clip"
        models={choices}
        size={[16, 9]}
        values={values}
        label="Make clip"
        disabled={!!job}
        onGenerate={(v) => void make.clip(frame, v).catch(fail)}
      />
      {asking && (
        <ConfirmDialog open title="Delete this clip?" action="Delete clip" danger onConfirm={remove} onCancel={() => setAsking(false)}>
          The file leaves the project folder. It can't be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}
