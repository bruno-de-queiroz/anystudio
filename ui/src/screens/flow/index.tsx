import { memo, useState } from 'react';
import { Button, Input, Segmented } from '../../components';
import {
  filmColumnWidth, flowSaysText, lengthFieldLimits, lengthFromInput, presetCurve, FLOW_PRESET_NAMES, frameWeights,
  shareLength, steadyCurve, type FlowMode, type FlowPresetName,
} from '../../lib/flow';
import { useGo } from '../../routes';
import { shallow, useFilm, useFilmStore } from '../../state';
import { filmOf, filmText, flowOf, framesIn, nextFrame, sceneSeconds } from '../timeline/flow';
import { Player } from './Player';
import { SceneGraph } from './SceneGraph';
import { TransitionButton } from './TransitionButton';
import { useFlowEdit } from './use-flow-edit';

export { Player };

let shownMode: FlowMode = 'pace';

const says = (frames: number[]) => frames.reduce((a, b) => a + b, 0);

function Tip({ mode }: { mode: FlowMode }) {
  return (
    <small className="tw:text-xs tw:text-dim" title="Click the line to add a point, click a point to remove it. Drag points and handles to shape the curve.">
      {mode === 'pace' ? 'High is short, low is long. Frames that change length need new clips.' : 'Above the middle is faster, below is slower. Nothing is rendered again.'}{' '}
      Click the line to add a point, click a point to remove it, drag it to move it.
    </small>
  );
}

const ROW = 'tw:mb-8 tw:flex tw:flex-wrap tw:items-center tw:gap-x-16 tw:gap-y-8';

function SceneFlow({ scene, mode, head, onPlay }: { scene: number; mode: FlowMode; head: React.ReactNode; onPlay: () => void }) {
  const seconds = useFilm((s) => sceneSeconds(s.project, scene), shallow);
  const text = useFilm((s) => flowSaysText(filmOf(s.project), flowOf(s.project, scene).frames, mode, 'scene'));
  const last = useFilm((s) => framesIn(s.project, scene).at(-1));
  const next = useFilm((s) => {
    const n = last === undefined ? undefined : nextFrame(s.project, last);
    return n?.scene ? s.project.scenes.findIndex((x) => x.id === s.project.frames.find((f) => f.id === n.id)!.sc) + 1 : 0;
  });
  const goes = useFilm((s) => !!last && !!(filmOf(s.project).joins[last] || filmOf(s.project).scenes.find((x) => x.id === scene)?.out));
  const store = useFilmStore();
  const edit = useFlowEdit();
  if (last === undefined) return null;
  const total = Math.round(says(seconds) * 10) / 10;
  const limits = lengthFieldLimits(seconds.length);

  const setLength = (value: string) => {
    const flow = flowOf(store.get().project, scene);
    const len = lengthFromInput(value, total, flow.frames.length);
    if (len === total) return;
    edit(scene, { pace: flow.pace, speed: flow.speed }, shareLength(frameWeights(flow.frames, flow.pace), flow.pace ?? steadyCurve(), len));
  };
  const preset = (name: FlowPresetName) => {
    const flow = flowOf(store.get().project, scene);
    const curve = presetCurve(name);
    const len = flow.frames.reduce((a, f) => a + f.dur, 0);
    edit(
      scene,
      { pace: flow.pace, speed: flow.speed, [mode]: curve },
      mode === 'pace' ? shareLength(frameWeights(flow.frames, flow.pace), curve, len) : undefined,
    );
  };

  return (
    <>
      <div className={ROW}>
        {head}
        {mode === 'pace' && (
          <label className="tw:flex tw:items-center tw:gap-8">
            <span className="tw:text-dim">Length</span>
            <Input
              key={total}
              type="number"
              className="tw:w-72!"
              aria-label="Scene length in seconds"
              min={limits.min}
              max={limits.max}
              step={0.5}
              defaultValue={total}
              onBlur={(e) => setLength(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setLength(e.currentTarget.value)}
            />
            <span className="tw:text-dim">s</span>
          </label>
        )}
        <span className="tw:text-dim" data-says="">{text}</span>
        <span className="tw:flex-1" />
        <span className="tw:flex tw:flex-wrap tw:gap-6">
          {FLOW_PRESET_NAMES.map((name) => (
            <Button key={name} small onClick={() => preset(name)} data-a="flP" data-k={name}>{name}</Button>
          ))}
        </span>
        <Button icon="play" title="Play this scene's pictures at this pace" onClick={onPlay} data-a="playS">Play</Button>
      </div>
      <SceneGraph scene={scene} mode={mode} />
      <div className={ROW}>
        <Tip mode={mode} />
        <span className="tw:flex-1" />
        {!!next && (
          <>
            <span className="tw:text-dim">{goes ? 'Goes into' : 'Cuts to'} scene {next}</span>
            <TransitionButton frame={last} scene={0} />
          </>
        )}
      </div>
    </>
  );
}

const Column = memo(function Column({ scene, mode, first }: { scene: number; mode: FlowMode; first: boolean }) {
  const number = useFilm((s) => s.project.scenes.findIndex((x) => x.id === scene) + 1);
  const width = useFilm((s) => filmColumnWidth(flowOf(s.project, scene).frames), shallow);
  const text = useFilm((s) => flowSaysText(filmOf(s.project), flowOf(s.project, scene).frames, mode, 'film'));
  const last = useFilm((s) => framesIn(s.project, scene).at(-1)!);
  const goesOn = useFilm((s) => !!nextFrame(s.project, last)?.scene);
  const go = useGo();
  return (
    <div style={{ flex: `${width.flex} 1 0`, minWidth: width.minWidth }} data-column-scene={scene}>
      <div className="tw:flex tw:h-28 tw:items-center tw:justify-between tw:gap-4">
        <Button variant="bare" className="tw:min-w-0 tw:truncate tw:p-0!" title={`Open scene ${number}`} onClick={() => go.scene(scene)} data-pk="scene" data-id={scene}>
          <b>Scene {number}</b> <span className="tw:text-dim">{text}</span>
        </Button>
        {goesOn && <TransitionButton frame={last} scene={number} small />}
      </div>
      <SceneGraph scene={scene} mode={mode} ends={first} />
    </div>
  );
});

export function FlowPanel({ scene }: { scene?: number }) {
  const [mode, setMode] = useState<FlowMode>(shownMode);
  const [playing, setPlaying] = useState(false);
  const scenes = useFilm((s) => s.project.scenes.filter((x) => s.project.frames.some((f) => f.sc === x.id)).map((x) => x.id), shallow);
  const filmSays = useFilm((s) => filmText(s.project));
  if (!scenes.length) return null;

  const head = (
    <Segmented
      label="Curve"
      className="tw:my-0! tw:w-176 tw:grid-cols-2!"
      value={mode}
      onChange={(v) => {
        shownMode = v as FlowMode;
        setMode(shownMode);
      }}
      segments={[
        { id: 'pace', label: 'Pacing', title: 'How long each frame is' },
        { id: 'speed', label: 'Speed', title: 'How fast the finished clips play' },
      ]}
    />
  );

  return (
    <section className="tw:mb-12" aria-label={scene === undefined ? 'Flow of the whole film' : 'Flow of this scene'} data-flow={scene ?? 'film'}>
      {scene === undefined ? (
        <>
          <div className={ROW}>
            {head}
            <span className="tw:text-dim" data-says="">{filmSays}</span>
            <span className="tw:flex-1" />
            <Button icon="play" title="Play all pictures at this pace" onClick={() => setPlaying(true)} data-a="play">Play</Button>
          </div>
          <div className="tw:flex tw:gap-4 tw:overflow-x-auto">
            {scenes.map((id, i) => <Column key={id} scene={id} mode={mode} first={i === 0} />)}
          </div>
          <Tip mode={mode} />
        </>
      ) : (
        <SceneFlow scene={scene} mode={mode} head={head} onPlay={() => setPlaying(true)} />
      )}
      {playing && <Player scene={scene} onClose={() => setPlaying(false)} />}
    </section>
  );
}
