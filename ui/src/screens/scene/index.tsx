import { Columns, LinkedAssets, NotesPanel } from '../../components/organisms';
import { useAskAgain } from '../../make/useAskAgain';
import { useFilm } from '../../state';
import { FlowPanel } from '../flow';
import { ScenePlan } from './ScenePlan';

export function SceneScreen({ scene: id }: { scene: number }) {
  const there = useFilm((s) => s.project.scenes.some((x) => x.id === id));
  const filled = useFilm((s) => s.project.frames.some((f) => f.sc === id));
  const askAgain = useAskAgain();
  if (!there) return null;
  const at = { level: 'scene', id } as const;
  return (
    <Columns
      key={id}
      data-scene={id}
      main={filled ? <FlowPanel scene={id} /> : <p className="tw:m-auto tw:text-dim">No frames in this scene yet.</p>}
      middle={
        <>
          <ScenePlan sceneId={id} />
          <LinkedAssets at={at} />
        </>
      }
      side={<NotesPanel at={at} label="Notes" onChanged={askAgain} />}
    />
  );
}
