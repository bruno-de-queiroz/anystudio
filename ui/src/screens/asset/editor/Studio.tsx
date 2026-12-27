import { memo, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { CameraStage, IconButton, JobProgress, PoseControls, ProgressBar, SizeFields, StandingFields, type CameraPanelProps, type CameraStageProps } from '../../../components';
import { cameraOf } from '../../../lib/prompts/asset-form';
import { closedRoom, sizeOf, studioHome, studioScene, ME, type Camera, type StageFigure, type Who } from '../../../lib/stage';
import { ASSET_FORMAT, type Id, type Layout, type View } from '../../../model';
import { saysJob, useFileSrc, useFilm, useFilmActions, useFilmStore, useJobActions, useJobs, useOverlayActions, type Job } from '../../../state';
import { AssetStage, measureAgain, poseFrom, serverApi, stageResources, StageView, useSolids, type AssetPose, type StageHandle } from '../../../stage';
import { bodyOf, propsOf, roomOf, sceneOf, sizeOfRoom, movesFrom, withMoves, withProps, type Moves } from '../../../stage/scene';
import { message } from '../changes';
import { PanoramaThumb } from '../PanoramaThumb';
import { usePanorama } from '../usePanorama';
import { EDITOR_STAGE, STUDIO_RATIO } from './stage-size';

export interface Pose {
  cam: Camera;
  who?: StageFigure;
  i?: string;
  props?: Moves; // stored in the scenario when the view is saved
}

const UNDO_STEPS = 100;

interface Props {
  asset: Id | undefined;
  state: Id | undefined;
  character: boolean;
  layout: Layout;
  height: number;
  view: string;
  pose: Pose | undefined;
  onPose: (pose: Pose) => void;
  onLook?: (pose: Pose | undefined) => void; // from where somebody looks at a scenario without having put the camera there
  shown?: View; // the view that is edited: its picture is laid into the panorama
  busy: boolean;
  fixed?: boolean; // the props of a scenario stay where they are
}

export const Studio = memo(function Studio(props: Props) {
  return props.character ? <Person {...props} /> : <Place {...props} />;
});

function Person({ asset, state, layout, height, view, pose, onPose, busy }: Props) {
  const own = useFilm((s) => bodyOf(s.project.assets.find((a) => a.id === asset)?.states.find((x) => x.id === state)));
  const src = useFileSrc();
  const body = useMemo(() => own && { url: src(own.file), j: own.j }, [own, src]);
  const faces = layout === 'grid';
  const home = useMemo(() => studioHome({ height, view, faces }), [height, view, faces]);
  const start = useMemo(() => studioScene({ height, view, faces }), [height, view, faces]);
  const value = useMemo<AssetPose | undefined>(() => (pose?.who ? { cam: pose.cam, who: pose.who } : undefined), [pose]);
  const shown = value ?? { cam: start.camera, who: start.who[ME]! };
  const latest = useRef(shown);
  useEffect(() => void (latest.current = shown));
  const [steps, setSteps] = useState<StageFigure[]>([]);
  const job = useJobs((list) => list.find((j) => j.kind === 'pose' && j.f === 'place'));
  const jobs = useJobActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const blocked = busy || !!job;
  const [net, setNet] = useState(false);

  const change = (next: AssetPose) => {
    const was = latest.current.who;
    if (JSON.stringify(was) !== JSON.stringify(next.who)) setSteps((list) => [...list, was].slice(-UNDO_STEPS));
    onPose(next);
  };
  const undo = () => {
    const was = steps.at(-1);
    if (!was) return false;
    if (blocked) return;
    setSteps(steps.slice(0, -1));
    onPose({ ...latest.current, who: was });
  };
  const describe = async (words: string, again?: boolean) => {
    const who = await poseFrom({ id: store.get().id!, api: serverApi, jobs }, 'place', shown.who, words, again);
    if (who) change({ ...latest.current, who: { ...who, h: latest.current.who.h, t: latest.current.who.t } });
  };
  return (
    <Framed
      ratio={STUDIO_RATIO}
      home={home}
      camera={shown.cam}
      controlNet={{ on: net, onChange: setNet }}
      onLens={(lens) => onPose({ ...shown, cam: { ...shown.cam, lens } })}
      busy={blocked}
      job={job}
      corner={steps.length > 0 && <IconButton icon="undo" look="over" label="Undo the last change to a figure (Ctrl+Z)" disabled={blocked} onClick={undo} data-a="dollBack" />}
      controls={
        <PoseControls
          figure={shown.who}
          label="Pose"
          busy={blocked}
          onPose={(words, again) => void describe(words, again).catch((e: unknown) => fail(message(e)))}
          onTurn={(degrees) => change({ ...shown, who: { ...shown.who, t: ((shown.who.t ?? 0) + degrees + 360) % 360, hand: 1 } })}
        />
      }
    >
      {(ref, onLook) => <AssetStage ref={ref} controlNet={net} onLook={onLook} onUndo={undo} value={value} onChange={change} layout={layout} height={height} view={view} body={body} busy={blocked} />}
    </Framed>
  );
}

/** The camera of a scenario. The props that belong to it stand where they are pinned; one that is moved stands elsewhere in this pose only. fixed: only the camera moves. */
export function Place({ asset, state, pose, onPose, onLook: looks, shown, busy, fixed = false }: Pick<Props, 'asset' | 'state' | 'pose' | 'onPose' | 'onLook' | 'shown' | 'busy' | 'fixed'>) {
  const assets = useFilm((s) => s.project.assets);
  const own = assets.find((a) => a.id === asset)?.states.find((x) => x.id === state);
  const moves = pose?.i === own?.views[0]?.i ? pose?.props : undefined;
  const at = useMemo(() => own && { ...own, props: withMoves(own.props, moves) }, [own, moves]);
  const { cast, who } = useMemo(() => propsOf(assets, at), [assets, at]);
  const [picked, pick] = useState('');
  const [steps, setSteps] = useState<(Moves | undefined)[]>([]);
  const prop = cast.find((r) => r.asset.id === picked)?.asset;
  const room = roomOf(at);
  const img = at?.views[0]?.i;
  const job = useJobs((jobs) => jobs.find((j) => j.kind === 'place' && j.img === img));
  const jobs = useJobActions();
  const store = useFilmStore();
  const film = useFilmActions();
  const { fail, toast } = useOverlayActions();
  const src = useFileSrc();
  const panorama = usePanorama(asset, state);
  const [resources] = useState(stageResources);
  const asked = useRef(false);
  const [texture, setTexture] = useState(true);
  const [sizes, setSizes] = useState(false);
  const [beside, setBeside] = useState(true);
  const [look, setLook] = useState<Camera | null>(null);
  const layers = useMemo(() => ({ texture, controlNet: false, sizes }), [texture, sizes]);

  useEffect(() => {
    if (room || !img || asked.current || jobs.list().some((j) => j.kind === 'place' && j.img === img)) return;
    asked.current = true;
    jobs
      .start({ kind: 'place', f: 'place', img, asset, state }, () => serverApi.extractGraph(store.get().id!, { image: img, known: [], empty: true }))
      .catch((e: unknown) => fail(message(e)));
  }, [room, img, asset, state, jobs, store, fail]);

  const kept = pose?.i === img ? pose?.cam : undefined;
  const measuring = useMemo(() => ({ id: store.get().id!, project: () => store.get().project, jobs, api: serverApi }), [store, jobs]);
  useSolids(measuring, at, fail);

  const camera = kept ?? room?.cam;
  const from = cameraOf(shown) as Pose | undefined;
  const laid = useMemo(() => (shown && room && closedRoom(room.geo) && from?.i === room.i && from.cam ? { url: src(shown.i)!, cam: from.cam } : undefined), [shown, room, from, src]);
  const scene = useMemo(
    () => room && { ...sceneOf({ camera, format: ASSET_FORMAT, cast, room: withProps(assets, at), who, geo: undefined, walls: false, src }), inside: closedRoom(room.geo), fixed, laid: beside ? laid : undefined },
    [room, assets, at, camera, src, cast, who, laid, beside, fixed],
  );
  if (!room || !scene) return job ? <ProgressBar says={saysJob(job)} progress={0} /> : null;
  const put = (cam: Camera, props?: Moves) => onPose({ cam, i: room.i, ...(props && { props }) });
  const move = (cam: Camera) => put(cam, moves);
  const pin = (figures: Who) => {
    setSteps((list) => [...list, moves].slice(-UNDO_STEPS));
    put(scene.camera, movesFrom(own!.props, figures));
  };
  const undo = () => {
    if (!steps.length) return false;
    if (busy) return;
    setSteps(steps.slice(0, -1));
    put(scene.camera, steps.at(-1));
  };
  const turn = (figure: Partial<StageFigure>) => pin({ ...who, [picked]: { ...who[picked]!, ...figure } });
  const measure = async () => {
    if (!asset || !state) return;
    const found = await measureAgain({ id: store.get().id!, project: () => store.get().project, film, jobs, api: serverApi, toast }, 'place', asset, state);
    if (!found) return;
    move({ ...(found.cam as Camera) });
    panorama?.paint();
  };
  return (
    <>
    <Framed around={scene.inside} home={room.cam as Camera} camera={scene.camera} texture={{ on: texture, onChange: setTexture }} picture={laid && { on: beside, onChange: setBeside }} sizes={{ on: sizes, onChange: setSizes, says: sizeOfRoom(room) }} onLens={(lens) => move({ ...scene.camera, lens })} onMeasure={() => void measure().catch((e: unknown) => fail(message(e)))} busy={busy || !!job} job={job} corner={steps.length > 0 && <IconButton icon="undo" look="over" label="Undo the last change to a prop (Ctrl+Z)" disabled={busy} onClick={undo} data-a="propBack" />} controls={
      prop && !fixed && (
        <PoseControls figure={who[picked]!} label={prop.n} busy={busy} onTurn={(degrees) => turn({ t: ((who[picked]!.t ?? 0) + degrees + 360) % 360 })}>
          <StandingFields
            tall={who[picked]!.h}
            above={who[picked]!.y ?? 0}
            tip={`Saved with ${prop.n}, for every scenario and frame`}
            busy={busy}
            onTall={(tall) => film.editAsset(picked, { tall }, { merge: `tall:${picked}` })}
            onAbove={(y) => turn({ y })}
            onOut={() => pin(Object.fromEntries(Object.entries(who).filter(([id]) => id !== picked)))}
          />
        </PoseControls>
      )
    }>
      {(ref, onLook) => (
        <>
          <StageView ref={ref} onLook={(look) => (onLook(look), setLook(look), looks?.(look ? { cam: look, i: room.i } : undefined))} onCamera={move} onFigures={pin} onUndo={undo} onSelect={pick} scene={scene} layers={layers} selected={prop ? picked : ''} busy={busy} resources={resources} className="tw:w-full" />
          {asset && state && <PanoramaThumb asset={asset} state={state} place={scene.place!} camera={look ?? scene.camera} />}
        </>
      )}
    </Framed>
    {panorama && <SizeFields size={sizeOf(room.geo.box!, room.cam as Camera)} busy={busy || !!panorama.job} onSize={panorama.resize} />}
    </>
  );
}

interface FramedProps extends Pick<CameraStageProps, 'corner' | 'controls' | 'ratio'>, Pick<CameraPanelProps, 'texture' | 'picture' | 'controlNet' | 'sizes' | 'onMeasure'> {
  around?: boolean; // the camera stands in the place
  home: Camera;
  camera: Camera;
  onLens: (mm: number) => void;
  busy: boolean;
  job?: Job;
  children: (ref: Ref<StageHandle>, onLook: (look: Camera | null) => void) => ReactNode;
}

function Framed({ around, home, camera, onLens, busy, job, texture, picture, controlNet, sizes, onMeasure, children, ...stage }: FramedProps) {
  const ref = useRef<StageHandle>(null);
  const [looking, setLooking] = useState(false);
  return (
    <CameraStage
      {...stage}
      most={EDITOR_STAGE}
      busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
      panel={{
        lens: camera.lens,
        onLens,
        busy,
        texture,
        picture,
        controlNet,
        sizes,
        onMeasure,
        onTurn: around ? (degrees) => ref.current?.lookTo(home.yaw + degrees, home.pitch) : undefined,
        looking,
        onBack: () => ref.current?.lookBack(),
        onPut: () => ref.current?.putCamera(),
        onReset: () => ref.current?.resetCamera(home),
      }}
      data-stage=""
    >
      {children(ref, (look) => setLooking(!!look))}
    </CameraStage>
  );
}
