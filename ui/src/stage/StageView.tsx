import { memo, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useFloat } from '../components';
import { createStage, viewSize, type Camera, type Layers, type Stage, type StageOptions, type StageScene, type TurnMode } from '../lib/stage';

export type StageHandle = Pick<Stage, 'lookBack' | 'putCamera' | 'resetCamera' | 'lookTo' | 'lookAtSelected' | 'turnSelected'>;

export interface StageViewProps extends Omit<StageOptions, 'scene' | 'layers' | 'selected' | 'busy' | 'turntable'> {
  scene: StageScene;
  layers: Layers;
  selected: string;
  busy?: boolean;
  turntable?: TurnMode;
  label?: string;
  className?: string;
  ref?: Ref<StageHandle>;
}

export const StageView = memo(function StageView(props: StageViewProps) {
  const { scene, layers, selected, busy = false, turntable, label = 'Camera view', className, ref, ...events } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const { box: small, style: smallSpot, grip } = useFloat<HTMLCanvasElement>('Turntable');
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

  const { texture, controlNet, sizes } = layers;
  useEffect(() => stage.current?.update({ layers: { texture, controlNet, sizes } }), [texture, controlNet, sizes]);
  useEffect(() => stage.current?.update({ scene, selected, busy }), [scene, selected, busy]);
  useEffect(() => {
    stage.current?.update({ turntable: turntable ? { canvas: small.current!, mode: turntable } : null });
  }, [turntable, small]);

  useImperativeHandle(
    ref,
    () => ({
      lookBack: () => stage.current?.lookBack(),
      putCamera: () => stage.current?.putCamera(),
      resetCamera: (home: Camera) => stage.current?.resetCamera(home),
      lookTo: (yaw: number, pitch: number) => stage.current?.lookTo(yaw, pitch),
      lookAtSelected: () => stage.current?.lookAtSelected(),
      turnSelected: (degrees: number) => stage.current?.turnSelected(degrees),
    }),
    [],
  );

  return (
    <div className={className} style={{ position: 'relative' }} data-float-in="">
      <canvas ref={canvas} width={960} height={viewSize(scene).height} aria-label={label} style={{ display: 'block', width: '100%', touchAction: 'none', cursor: 'grab' }} />
      {turntable ? (
        <canvas
          ref={small}
          width={1344}
          height={768}
          role="img"
          aria-label="The views of the turntable"
          title="Drag to move"
          {...grip}
          data-turntable=""
          style={{ position: 'absolute', left: 10, bottom: 10, width: '26%', touchAction: 'none', cursor: 'move', ...smallSpot }}
        />
      ) : null}
    </div>
  );
});
