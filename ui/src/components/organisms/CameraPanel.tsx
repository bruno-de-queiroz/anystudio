import type { ReactNode } from 'react';
import { Button, type DataProps } from '../atoms';
import { CheckField, FloatingPanel, Segmented } from '../molecules';

export const LOOK_AROUND = 'Drag the view to look around, hold Shift to slide, scroll to move closer. The camera stays where it is.';
export const LENSES = [24, 35, 50, 85];

const WAYS = [
  ['Left', 90],
  ['Ahead', 0],
  ['Right', -90],
  ['Behind', 180],
] as const;

export interface CameraPanelProps extends DataProps {
  lens: number;
  onLens: (mm: number) => void;
  busy?: boolean;
  lensLocked?: boolean;
  texture?: { on: boolean; onChange: (on: boolean) => void };
  picture?: { on: boolean; onChange: (on: boolean) => void };
  controlNet?: { on: boolean; onChange: (on: boolean) => void };
  sizes?: { on: boolean; onChange: (on: boolean) => void; says?: string };
  onRegeneratePlace?: () => void;
  onMeasure?: () => void;
  onTurn?: (degrees: number) => void; // from the way the photo looks, to the left
  looking: boolean;
  onBack: () => void;
  onPut: () => void;
  onReset: () => void;
  children?: ReactNode;
}

export function CameraPanel(p: CameraPanelProps) {
  const { lens, onLens, busy, lensLocked, texture, picture, controlNet, sizes, onRegeneratePlace, onMeasure, onTurn, looking, onBack, onPut, onReset, children, ...rest } = p;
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
          segments={lenses.map((l) => ({ id: String(l), label: `${l}mm`, props: { 'data-l': l } }))}
          onChange={(l) => onLens(Number(l))}
        />
        {texture && (
          <CheckField look="panel" label="Texture" title="Off: only the shapes of the place and its big objects" checked={texture.on} onChange={texture.onChange} data-bare="" />
        )}
        {picture && (
          <CheckField look="panel" label="This view" title="The picture of this view, in its place in the panorama" checked={picture.on} onChange={picture.onChange} data-laid="" />
        )}
        {controlNet && (
          <CheckField look="panel" label="ControlNet" title="The poses as the picture model gets them" checked={controlNet.on} onChange={controlNet.onChange} data-net="" />
        )}
        {sizes && <CheckField look="panel" label="Sizes" title="How high people and things are in this place" checked={sizes.on} onChange={sizes.onChange} data-sizes="" />}
        {sizes?.on && sizes.says && <small className="tw:basis-full tw:text-xs tw:text-dim">{sizes.says}</small>}
        {onRegeneratePlace && (
          <Button icon="again" className="tw:basis-full tw:justify-center" title="Paint the place from this camera again, without people" disabled={busy} onClick={onRegeneratePlace}>
            Regenerate place
          </Button>
        )}
        {onMeasure && (
          <Button icon="again" className="tw:basis-full tw:justify-center" title="Measure the size and shape of this place again, for every frame in it" disabled={busy} onClick={onMeasure} data-a="measure">
            Measure again
          </Button>
        )}
      </div>
      {onTurn && (
        <div className="tw:grid tw:auto-cols-[minmax(0,1fr)] tw:grid-flow-col tw:gap-6" role="group" aria-label="Look">
          {WAYS.map(([way, degrees]) => (
            <Button key={way} className={small} title={degrees ? `Look ${way === 'Behind' ? 'behind' : `to the ${way.toLowerCase()} of`} the picture of the place` : 'Look where the picture of the place looks'} disabled={busy} onClick={() => onTurn(degrees)} data-turn={degrees}>
              {way}
            </Button>
          ))}
        </div>
      )}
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
      {children ?? <small className="tw:text-xs tw:text-dim">{LOOK_AROUND}</small>}
    </FloatingPanel>
  );
}
