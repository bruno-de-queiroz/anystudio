import { LevelSheet, LinkedAssets, NotesPanel } from '../../components/organisms';
import { useFilm } from '../../state';
import { FlowPanel } from '../flow';
import { ScenePlan } from './ScenePlan';

export function SceneScreen({ scene: id }: { scene: number }) {
  const there = useFilm((s) => s.project.scenes.some((x) => x.id === id));
  if (!there) return null;
  const at = { level: 'scene', id } as const;
  return (
    <LevelSheet
      flow={<FlowPanel scene={id} />}
      left={
        <>
          <ScenePlan sceneId={id} />
          <LinkedAssets at={at} />
        </>
      }
      right={<NotesPanel at={at} label="Role" />}
    />
  );
}
