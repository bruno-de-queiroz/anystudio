import { memo, useEffect, useRef } from 'react';
import { useFileSrc, useFilm, useFilmStore } from '../state';
import { stageResources } from './context';
import { stageFrame } from './scene';
import { drawThumbnail } from './thumbnail';
import { useFrameScene } from './useFrameScene';

export const FrameThumb = memo(function FrameThumb({ id, className }: { id: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const store = useFilmStore();
  const src = useFileSrc();
  const { scene } = useFrameScene(id);
  const figures = useFilm((s) => stageFrame(s.project, id)?.figs);

  useEffect(() => {
    const resources = stageResources();
    const draw = () => {
      if (canvas.current?.getContext('2d')) drawThumbnail(canvas.current, store.get().project, id, resources, src);
    };
    draw();
    const stop = resources.subscribe(draw);
    return () => void stop();
  }, [scene, figures, id, store, src]);

  return <canvas ref={canvas} width={640} height={360} className={className} data-room={id} />;
});
