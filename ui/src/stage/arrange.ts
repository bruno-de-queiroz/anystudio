import type { StageContext } from './context';
import { arrange, syncHeights } from './edits';
import { readPlace } from './jobs';
import { backgroundOf, roomOf, stageResolved } from './scene';

const unreadable = new Set<string>();

const NO_SHAPE =
  'The 3D shape of this place could not be read, so the camera shows a plain room. Try a picture that shows its floor.';

type Quietly = <T>(run: () => T) => T;

/** Brings the 3D scene of a frame up to date with its links, reading the place first when nobody has. */
export async function arrangeFrame(ctx: StageContext, frame: number, quietly: Quietly = (run) => run()): Promise<void> {
  const background = backgroundOf(stageResolved(ctx.project(), frame));
  const picture = background?.views[0]!.i;
  const run = () => {
    const next = (p: ReturnType<StageContext['project']>) => syncHeights(arrange(p, frame, !!picture && unreadable.has(picture)));
    if (next(ctx.project()) !== ctx.project()) quietly(() => ctx.film.result(next));
  };
  if (background && !roomOf(background.state) && !unreadable.has(picture!)) {
    try {
      const room = await readPlace(ctx, frame, background);
      if (!room) return;
      if (!room.geo.p.some(Boolean)) throw new Error(NO_SHAPE);
    } catch (e) {
      unreadable.add(picture!);
      run();
      throw e;
    }
  }
  run();
}
