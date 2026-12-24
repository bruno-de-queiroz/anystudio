import type { ReactNode } from 'react';
import { Button, type DataProps } from '../atoms';
import { CheckField, FloatingPanel, Segmented } from '../molecules';

export const LENSES = [24, 35, 50, 85];

export interface CameraPanelProps extends DataProps {
  lens: number;
  onLens: (mm: number) => void;
  /** Something is being made: what would change the picture waits. */
  busy?: boolean;
  /** A lens can't change while the camera of a place is read. */
  lensLocked?: boolean;
  /** Only the shapes of the place, or its pictures too; only where there is a 3D set. */
  texture?: { on: boolean; onChange: (on: boolean) => void };
  /** The poses as the model gets them; only where figures stand. */
  controlNet?: { on: boolean; onChange: (on: boolean) => void };
  /** Only a frame with its own place. */
  onRegeneratePlace?: () => void;
  /** Whether the view was moved away from the camera. */
  looking: boolean;
  onBack: () => void;
  onPut: () => void;
  onReset: () => void;
  /** The controls of the figures. They bring their own hint. */
  children?: ReactNode;
}

/** The floating panel of a camera view: lens, what is drawn, and looking around. */
export function CameraPanel(p: CameraPanelProps) {
  const { lens, onLens, busy, lensLocked, texture, controlNet, onRegeneratePlace, looking, onBack, onPut, onReset, children, ...rest } = p;
  const lenses = [...new Set([...LENSES, lens])].sort((a, b) => a - b);
  const small = 'tw:justify-center tw:px-4! tw:py-5! tw:text-sm tw:whitespace-nowrap';
  return (
    <FloatingPanel label="Camera" {...rest}>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-12">
        <Segmented
          label="Lens"
          look="lens"
          className="tw:basis-full"
          value={String(lens)}
          disabled={lensLocked && busy}
          segments={lenses.map((l) => ({ id: String(l), label: `${l} mm`, props: { 'data-l': l } }))}
          onChange={(l) => onLens(Number(l))}
        />
        {texture && (
          <CheckField look="panel" label="Texture" title="Off: only the shapes of the place and its big objects" checked={texture.on} onChange={texture.onChange} data-bare="" />
        )}
        {controlNet && (
          <CheckField look="panel" label="ControlNet" title="The poses as the picture model gets them" checked={controlNet.on} onChange={controlNet.onChange} data-net="" />
        )}
        {onRegeneratePlace && (
          <Button icon="again" className="tw:basis-full tw:justify-center" title="Paint the place from this camera again, without people" disabled={busy} onClick={onRegeneratePlace}>
            Regenerate place
          </Button>
        )}
      </div>
      <div className="tw:grid tw:auto-cols-[minmax(0,1fr)] tw:grid-flow-col tw:gap-6">
        <Button className={small} title="Back to camera" disabled={!looking} onClick={onBack} data-a="lookBack">
          Back
        </Button>
        <Button className={small} title="Put camera here" disabled={busy || !looking} onClick={onPut} data-a="lookSet">
          Put here
        </Button>
        <Button className={small} title="Reset camera to where it started" disabled={busy} onClick={onReset} data-a="stageHome">
          Reset
        </Button>
      </div>
      {children ?? (
        <small className="tw:text-xs tw:text-dim">Drag the view to look around, hold Shift to slide, scroll to move closer. The camera stays where it is.</small>
      )}
    </FloatingPanel>
  );
}
