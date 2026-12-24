import { changeMessage, flowSnapshot, unrenderedClipCount, type Curve } from '../../lib/flow';
import type { Project } from '../../model';
import { useFilmActions, useFilmStore, useOverlayActions } from '../../state';
import { filmOf, flowOf } from '../timeline/flow';

const snapshot = (p: Project, scene: number) => flowSnapshot(flowOf(p, scene));
const unrendered = (p: Project, scene: number) => unrenderedClipCount(filmOf(p), flowOf(p, scene).frames);

export function useFlowEdit() {
  const store = useFilmStore();
  const film = useFilmActions();
  const { toast } = useOverlayActions();
  return (scene: number, curves: { pace?: Curve; speed?: Curve }, lengths?: number[], merge?: boolean) => {
    const before = store.get().project;
    const change = film.editFlow(scene, curves, lengths, merge ? { merge: `flow:${scene}` } : undefined);
    const after = store.get().project;
    if (snapshot(before, scene) === snapshot(after, scene)) return;
    const was = flowOf(before, scene).frames;
    const changed = flowOf(after, scene).frames.filter((f, i) => f.dur !== was[i]?.dur).length;
    toast({
      text: changeMessage(changed, unrendered(after, scene) - unrendered(before, scene)),
      undo: () => film.undoStep(change?.step),
    });
  };
}
