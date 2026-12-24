import { memo, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { CameraPanel, ProgressBar } from '../../../components';
import { studioHome, studioScene, ME, type Camera, type StageFigure } from '../../../lib/stage';
import type { Id, Layout } from '../../../model';
import { saysJob, useFileSrc, useFilm, useFilmStore, useJobActions, useJobs, useOverlayActions } from '../../../state';
import { AssetStage, serverApi, stageResources, StageView, type AssetPose, type StageHandle } from '../../../stage';
import { roomOf, sceneOf } from '../../../stage/scene';
import { message } from '../changes';

export interface Pose {
  cam: Camera;
  who?: StageFigure;
  i?: string;
}

const LAYERS = { texture: true, controlNet: false };

interface Props {
  asset: Id | undefined;
  state: Id | undefined;
  character: boolean;
  layout: Layout;
  height: number;
  view: string;
  pose: Pose | undefined;
  onPose: (pose: Pose) => void;
  busy: boolean;
}

export const Studio = memo(function Studio(props: Props) {
  return props.character ? <Person {...props} /> : <Place {...props} />;
});

function Person({ layout, height, view, pose, onPose, busy }: Props) {
  const faces = layout === 'grid';
  const home = useMemo(() => studioHome({ height, view, faces }), [height, view, faces]);
  const start = useMemo(() => studioScene({ height, view, faces }), [height, view, faces]);
  const value = useMemo<AssetPose | undefined>(() => (pose?.who ? { cam: pose.cam, who: pose.who } : undefined), [pose]);
  const shown = value ?? { cam: start.camera, who: start.who[ME]! };
  return (
    <Framed home={home} camera={shown.cam} onLens={(lens) => onPose({ ...shown, cam: { ...shown.cam, lens } })} busy={busy}>
      {(ref, onLook) => <AssetStage ref={ref} onLook={onLook} value={value} onChange={onPose} layout={layout} height={height} view={view} busy={busy} />}
    </Framed>
  );
}

function Place({ asset, state, pose, onPose, busy }: Props) {
  const room = useFilm((s) => roomOf(s.project.assets.find((a) => a.id === asset)?.states.find((x) => x.id === state)));
  const img = useFilm((s) => s.project.assets.find((a) => a.id === asset)?.states.find((x) => x.id === state)?.views[0]?.i);
  const format = useFilm((s) => (s.project.film as { format?: string }).format);
  const job = useJobs((jobs) => jobs.find((j) => j.kind === 'place' && j.img === img));
  const jobs = useJobActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const src = useFileSrc();
  const [resources] = useState(stageResources);
  const asked = useRef(false);

  useEffect(() => {
    if (room || !img || asked.current || jobs.list().some((j) => j.kind === 'place' && j.img === img)) return;
    asked.current = true;
    jobs
      .start({ kind: 'place', f: 'place', img, asset, state }, () => serverApi.extractGraph(store.get().id!, { image: img, known: [] }))
      .catch((e: unknown) => fail(message(e)));
  }, [room, img, asset, state, jobs, store, fail]);

  const kept = pose?.i === img ? pose?.cam : undefined;
  const camera = kept ?? room?.cam;
  const scene = useMemo(
    () => room && sceneOf({ camera, format, cast: [], room, who: undefined, geo: undefined, walls: false, src }),
    [room, camera, format, src],
  );
  if (!room || !scene) return job ? <ProgressBar says={saysJob(job)} progress={0} /> : null;
  const move = (cam: Camera) => onPose({ cam, i: room.i });
  return (
    <Framed home={room.cam as Camera} camera={scene.camera} onLens={(lens) => move({ ...scene.camera, lens })} busy={busy}>
      {(ref, onLook) => (
        <StageView ref={ref} onLook={onLook} onCamera={move} scene={scene} layers={LAYERS} selected="" busy={busy} resources={resources} className="tw:w-full" />
      )}
    </Framed>
  );
}

interface FramedProps {
  home: Camera;
  camera: Camera;
  onLens: (mm: number) => void;
  busy: boolean;
  children: (ref: Ref<StageHandle>, onLook: (look: Camera | null) => void) => ReactNode;
}

function Framed({ home, camera, onLens, busy, children }: FramedProps) {
  const ref = useRef<StageHandle>(null);
  const [looking, setLooking] = useState(false);
  return (
    <div className="tw:flex tw:flex-wrap tw:items-start tw:gap-12" data-stage="">
      <div className="tw:max-w-[calc(46vh*1.75)] tw:min-w-0 tw:flex-1">{children(ref, (look) => setLooking(!!look))}</div>
      <div className="tw:w-252">
        <CameraPanel
          lens={camera.lens}
          onLens={onLens}
          busy={busy}
          looking={looking}
          onBack={() => ref.current?.lookBack()}
          onPut={() => ref.current?.putCamera()}
          onReset={() => ref.current?.resetCamera(home)}
        />
      </div>
    </div>
  );
}
