import { useId, useState, type ReactNode } from 'react';
import { Button, IconButton, Input } from '../atoms';
import { NumberField } from '../molecules';
import { LOOK_AROUND } from './CameraPanel';
import { POSE_LIBRARY, poseOf } from '../../lib/poses';

const POSES: string[] = Object.values(POSE_LIBRARY).map((p) => p.name);

interface Posed {
  ps?: string;
  say?: string;
  j?: unknown;
}

export interface PoseControlsProps {
  figure: Posed;
  label: string;
  busy?: boolean;
  waiting?: boolean;
  onPose?: (words: string, again?: boolean) => void;
  onTurn: (degrees: number) => void;
  note?: ReactNode;
  children?: ReactNode;
}

export function PoseControls({ figure, label, busy, waiting, onPose, onTurn, note, children }: PoseControlsProps) {
  return (
    <div className="tw:grid tw:gap-10" data-stg="">
      {onPose && <PoseForm key={`${label}:${figure.say ?? figure.ps ?? ''}:${!!figure.j}`} figure={figure} label={label} busy={busy || waiting} onPose={onPose} />}
      {note}
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
        <span className="tw:text-dim">Turn</span>
        <IconButton icon="undo" label="Turn left" disabled={busy} onClick={() => onTurn(-45)} data-a="stageTurn" data-t="-45" />
        <IconButton icon="redo" label="Turn right" disabled={busy} onClick={() => onTurn(45)} data-a="stageTurn" data-t="45" />
        {children}
      </div>
      <small className="tw:text-xs tw:text-dim">{onPose ? 'Describe any pose in your own words, or drag the yellow points: the one on the face turns the head. Drag the body to move the person.' : LOOK_AROUND}</small>
    </div>
  );
}

export interface StandingFieldsProps {
  tall: number;
  above: number;
  tip: string;
  busy?: boolean;
  onTall: (metres: number) => void;
  onAbove: (metres: number) => void;
  onOut: () => void;
  children?: ReactNode;
}

/** How high somebody or something is and stands, for the controls of its figure. */
export function StandingFields({ tall, above, tip, busy, onTall, onAbove, onOut, children }: StandingFieldsProps) {
  return (
    <>
      <NumberField inline label="Height" unit="cm" min={1} max={250} title={tip} disabled={busy} value={Math.round(tall * 100)} onChange={(cm) => cm && onTall(cm / 100)} data-sth="h" />
      <NumberField inline label="Above the floor" unit="cm" min={0} max={250} disabled={busy} value={Math.round(above * 100)} onChange={(cm) => cm !== '' && cm >= 0 && onAbove(cm / 100)} data-sth="y" />
      {children}
      <Button disabled={busy} onClick={onOut} data-a="stageOut">
        Take out
      </Button>
    </>
  );
}

function PoseForm({ figure, label, busy, onPose }: { figure: Posed; label: string; busy?: boolean; onPose: (words: string, again?: boolean) => void }) {
  const list = useId();
  const [words, setWords] = useState(figure.say ?? (figure.j ? '' : poseOf(figure.ps).name));
  return (
    <form
      className="tw:flex tw:flex-wrap tw:items-center tw:gap-8"
      data-pose=""
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (words.trim()) onPose(words.trim());
      }}
    >
      <Input list={list} maxLength={200} value={words} disabled={busy} autoComplete="off" aria-label={label} placeholder={figure.j ? 'Set by hand. Describe another pose' : 'Describe the pose'} onChange={(e) => setWords(e.target.value)} />
      <datalist id={list}>
        {POSES.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Button type="submit" className="tw:flex-1 tw:justify-center" disabled={busy}>
        Set pose
      </Button>
      {figure.say && !!figure.j && (
        <Button icon="again" className="tw:flex-1 tw:justify-center" disabled={busy} onClick={() => onPose(figure.say!, true)} data-a="poseAgain">
          Try again
        </Button>
      )}
    </form>
  );
}
