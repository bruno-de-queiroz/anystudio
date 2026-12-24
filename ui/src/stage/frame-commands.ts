/* What the buttons around the camera view do to a frame */
import { putOn } from '../lib/stage';
import type { Id } from '../model';
import type { StageCommands } from '../screens/frame/stage-slot';
import type { FilmState, ReadStore, Toast } from '../state';
import { busyWith, type StageContext } from './context';
import type { dollsFor } from './dolls';
import { begin, figureFields, setFrame } from './edits';
import { roll, setPose, standWhere, whereAgain } from './jobs';
import { heightOf, sceneOfFrame, stageFrame, stageResolved, START_CAMERA } from './scene';
import { readScene } from './tools';
import type { StageHandle } from './StageView';

export interface CommandContext {
  ctx: StageContext;
  frame: number;
  store: ReadStore<FilmState>;
  dolls: ReturnType<typeof dollsFor>;
  view: () => StageHandle | null;
  /** The empty place from the camera, as Make does it. */
  paint: (frame: number) => Promise<void>;
  toast: (toast: Omit<Toast, 'id'>) => void;
  fail: (error: unknown) => void;
}

/** The figures of one step back, with the heights the assets had. */
export function stepBack({ ctx, frame, dolls }: CommandContext) {
  const assets = new Set(ctx.project().assets.map((a) => a.id));
  const got = dolls.back((id) => assets.has(id));
  const back = got.stage;
  if (!back) return;
  const tall = new Map(got.tall);
  dolls.quietly(() =>
    ctx.film.change('Undo figure', (p) => {
      const next = tall.size ? { ...p, assets: p.assets.map((a) => (tall.has(a.id) ? { ...a, tall: tall.get(a.id) } : a)) } : p;
      return setFrame(next, frame, figureFields(next, frame, back.who, { out: back.out, sel: back.sel }));
    }),
  );
}

export function frameCommands(c: CommandContext): StageCommands {
  const { ctx, frame, dolls, toast, fail } = c;
  const now = () => stageFrame(ctx.project(), frame)!;
  const quiet: StageContext = { ...ctx, film: { ...ctx.film, result: (edit) => dolls.quietly(() => ctx.film.result(edit)) } };
  const undoable = (step: number | undefined, text: string) =>
    step !== undefined && toast({ text, undo: () => void ctx.film.undoStep(step) });

  async function findAgain() {
    const f = now();
    if (!sceneOfFrame(ctx.project(), frame, (file) => file).place) {
      await readScene(frame, ctx, ctx.api, { seed: roll() });
    } else if (f.stage?.first) {
      dolls.quietly(() => ctx.film.result((p) => begin(p, frame)));
      await standWhere(quiet, frame);
    } else {
      const chosen = ctx.project().assets.find((a) => a.id === f.stage?.sel && a.t === 'Character');
      const step = await whereAgain(ctx, frame);
      undoable(step, chosen ? `${chosen.n} has a new place and pose` : 'Everybody has a new place and pose');
    }
  }

  /* a second painting is another try, so the one before can come back */
  async function regenerate() {
    if (busyWith(ctx.jobs, frame, ['pic', 'place', 'where', 'pose', 'room'])) return;
    const before = now().stage?.plate;
    await c.paint(frame);
    const after = now().stage?.plate;
    if (before && after && after.k === before.k && after.i !== before.i)
      toast({ text: 'The place was painted again', undo: () => void ctx.film.editFrame(frame, { stage: { ...now().stage!, plate: before } }) });
  }

  function place(asset: Id) {
    const stage = now().stage;
    const r = stageResolved(ctx.project(), frame).find((x) => x.asset.id === asset);
    if (!stage || !r) return;
    ctx.film.change('Put in the view', (p) => {
      const scene = sceneOfFrame(p, frame, (file) => file);
      const { [asset]: _out, ...out } = stage.out ?? {};
      return setFrame(p, frame, figureFields(p, frame, putOn(scene, asset, heightOf(r)), { out, sel: asset }));
    });
  }

  return {
    back: () => c.view()?.lookBack(),
    put: () => c.view()?.putCamera(),
    reset() {
      const f = now();
      const room = sceneOfFrame(ctx.project(), frame, (file) => file).place;
      const home = room?.cam ?? (f.at && f.at.img === f.img ? f.at.cam : undefined) ?? START_CAMERA;
      c.view()?.resetCamera({ ...home });
    },
    undo: () => stepBack(c),
    findAgain: () => void findAgain().catch(fail),
    regeneratePlace: () => void regenerate().catch(fail),
    pose: (asset, words, again) => void setPose(ctx, frame, asset, words, again).catch(fail),
    place,
    lookAt: () => c.view()?.lookAtSelected(),
  };
}
