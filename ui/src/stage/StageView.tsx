/* The camera view in React. It only passes on what has changed: drawing and dragging happen on the canvas */
import { memo, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { createStage, type Camera, type Layers, type Stage, type StageOptions, type StageScene, type TurnMode } from '../lib/stage';

export type StageHandle = Pick<Stage, 'lookBack' | 'putCamera' | 'resetCamera' | 'lookAtSelected' | 'turnSelected'>;

export interface StageViewProps extends Omit<StageOptions, 'scene' | 'layers' | 'selected' | 'busy' | 'turntable'> {
  /** A new object only when the scene changes. */
  scene: StageScene;
  layers: Layers;
  selected: string;
  busy?: boolean;
  /** Set for a turntable or a grid: a small picture of all views. */
  turntable?: TurnMode;
  label?: string;
  className?: string;
  ref?: Ref<StageHandle>;
}

export const StageView = memo(function StageView(props: StageViewProps) {
  const { scene, layers, selected, busy = false, turntable, label = 'Camera view', className, ref, ...events } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(null);

  useEffect(() => {
    /* the handlers of the first drawing are replaced right below, on every commit */
    const made = createStage(canvas.current!, { ...props, turntable: null });
    stage.current = made;
    return () => {
      made.destroy();
      stage.current = null;
    };
    // made once; the effects below pass on what changes
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => stage.current?.listen(events));

  const { texture, controlNet } = layers;
  useEffect(() => stage.current?.update({ layers: { texture, controlNet } }), [texture, controlNet]);
  useEffect(() => stage.current?.update({ scene, selected, busy }), [scene, selected, busy]);
  useEffect(() => {
    stage.current?.update({ turntable: turntable ? { canvas: small.current!, mode: turntable } : null });
  }, [turntable]);

  useImperativeHandle(
    ref,
    () => ({
      lookBack: () => stage.current?.lookBack(),
      putCamera: () => stage.current?.putCamera(),
      resetCamera: (home: Camera) => stage.current?.resetCamera(home),
      lookAtSelected: () => stage.current?.lookAtSelected(),
      turnSelected: (degrees: number) => stage.current?.turnSelected(degrees),
    }),
    [],
  );

  return (
    <div className={className} style={{ position: 'relative' }}>
      <canvas ref={canvas} width={960} height={540} aria-label={label} style={{ width: '100%', touchAction: 'none', cursor: 'grab' }} />
      {turntable ? (
        <canvas
          ref={small}
          width={1344}
          height={768}
          role="img"
          aria-label="The views of the turntable"
          style={{ position: 'absolute', left: 10, bottom: 10, width: '26%', pointerEvents: 'none' }}
        />
      ) : null}
    </div>
  );
});
