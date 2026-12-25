// @vitest-environment jsdom
import { act, useEffect, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MakeProvider, type Make } from '../make';
import { StageSlotProvider, type StageCommands, type StageReport, type StageSlot } from '../screens/frame/stage-slot';
import { editState, useFilmActions, useFilmStore } from '../state';
import { fakeBackend } from '../state/fake';
import { Providers } from '../state/Providers';
import { FrameStage } from './FrameStage';
import { fakeApi, figure, ROOM, stageFilm } from './sample';
import { fitPlace } from './measured';
import { stageFrame } from './scene';
import type { StageViewProps } from './StageView';

const view = vi.hoisted(() => ({ props: undefined as unknown, drawn: 0 }));
vi.mock('./StageView', () => ({
  StageView: (props: unknown) => {
    view.props = props;
    view.drawn++;
    return null;
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let film: ReturnType<typeof useFilmActions>;
let store: ReturnType<typeof useFilmStore>;
let commands: StageCommands;
let report: StageReport;

function Grab() {
  const a = useFilmActions();
  const s = useFilmStore();
  useEffect(() => {
    film = a;
    store = s;
    void a.open('one');
  }, [a, s]);
  return null;
}

const slot: StageSlot = {
  frame: 1,
  busy: false,
  controlNet: false,
  sizes: false,
  report: (state) => void (report = state),
  provide: (given) => {
    commands = given;
    return () => {};
  },
};
const api = fakeApi();
const props = () => view.props as StageViewProps;
const frame = () => stageFrame(store.get().project, 1)!;
const who = () => frame().stage!.who['mara']!;

beforeEach(async () => {
  const data = stageFilm({ img: 'frame.png', stage: { n: 'room', who: { mara: figure() }, sel: 'mara' } });
  root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <Providers backend={fakeBackend({ one: data })} finish={() => {}}>
        <MakeProvider value={{ place: async () => {} } as unknown as Make}>
          <Grab />
          <Opened />
        </MakeProvider>
      </Providers>,
    ),
  );
});
afterEach(() => act(() => root.unmount()));

function Opened() {
  const s = useFilmStore();
  const id = useSyncExternalStore(s.subscribe, () => s.get().id);
  return id ? (
    <StageSlotProvider value={slot}>
      <FrameStage api={api} />
    </StageSlotProvider>
  ) : null;
}

describe('FrameStage', () => {
  it('stores a gesture as one step, and Ctrl+Z gives the figure back without moving the camera', async () => {
    expect(report).toMatchObject({ staged: true, ownPlace: false, canUndo: false });
    act(() => props().onFigures!({ mara: figure({ x: 1, hand: 1 }) }));
    expect(who().x).toBe(1);
    expect(frame().old).toBe(true);
    expect(store.get().undo).toBe('Move figure');
    expect(report.canUndo).toBe(true);
    act(() => void film.undo());
    expect(store.get().undo).toBeUndefined();
    act(() => void film.redo());

    act(() => props().onCamera!({ yaw: 40, pitch: 8, dist: 5, lens: 35 }));
    expect(report.ownPlace).toBe(true);
    act(() => void props().onUndo!());
    expect(who().x).toBe(0);
    expect(frame().cam!.yaw).toBe(40);
    expect(props().onUndo!()).toBe(false);
  });

  it('counts the buttons beside the view too, and gives heights back to the asset', () => {
    act(() => {
      film.editAsset('mara', { tall: 1.8 });
      film.editFrame(1, { stage: { ...frame().stage!, who: { mara: figure({ h: 1.8 }) } } });
    });
    act(() => commands.undo());
    expect(who().h).toBe(1.6);
    expect(store.get().project.assets.find((a) => a.id === 'mara')!.states[0]!.tall ?? 1.6).toBe(1.6);
  });

  it('takes back no figures from before the place was measured again', () => {
    act(() => props().onFigures!({ mara: figure({ x: 1, hand: 1 }) }));
    expect(report.canUndo).toBe(true);
    const cam = { ...ROOM.cam, ty: 0.7 };
    act(() => film.result((p) => fitPlace(p, editState(p, 'room', 'rooms', { room: { ...ROOM, cam } }), 'room', 'rooms')));
    expect(frame().cam).toEqual(cam);
    expect(report.canUndo).toBe(false);
  });

  it('takes a pick as a step of the film, and is not drawn again for other things', () => {
    act(() => props().onSelect!(''));
    expect(frame().stage!.sel).toBe('');
    expect(store.get().undo).toBe('Edit frame');
    const drawn = view.drawn;
    act(() => void film.editFrame(1, { script: 'Something else' }));
    expect(view.drawn).toBe(drawn);
  });
});
