import { Button, type DataProps } from '../../components/atoms';
import { NumberField } from '../../components/molecules';

export interface PlanControlsProps extends DataProps {
  hasPlan: boolean;
  editing: boolean;
  width: number;
  turn: number;
  shared: number[];
  onChoose: () => void;
  onChange: () => void;
  onRemove: () => void;
  onStartEdit: () => void;
  onDone: () => void;
  onCancel: () => void;
  onWidth: (metres: number) => void;
  onTurn: (degrees: number) => void;
  onTurn90: () => void;
  onLeave: () => void;
}

export function PlanControls({ hasPlan, editing, width, turn, shared, onChoose, onChange, onRemove, onStartEdit, onDone, onCancel, onWidth, onTurn, onTurn90, onLeave, ...rest }: PlanControlsProps) {
  if (!hasPlan) return (
    <div className="tw:flex tw:justify-center" {...rest}>
      <Button icon="plus" onClick={onChoose}>
        Use my own floor plan
      </Button>
    </div>
  );
  if (!editing)
    return (
      <div className="tw:flex tw:flex-wrap tw:justify-center tw:gap-8" {...rest}>
        <Button onClick={onStartEdit}>Move or resize</Button>
        <Button onClick={onChange}>Change picture</Button>
        <Button onClick={onRemove}>Remove</Button>
      </div>
    );
  return (
    <div className="tw:flex tw:flex-col tw:gap-8" {...rest}>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-8">
        <NumberField label="Width" unit="m" value={width} min={1} max={60} step={0.1} className="tw:w-96" onBlur={onLeave} onChange={(v) => v !== '' && onWidth(v)} inline />
        <NumberField label="Turned" unit="°" value={turn} min={-360} max={360} step={1} className="tw:w-96" onBlur={onLeave} onChange={(v) => v !== '' && onTurn(v)} inline />
        <Button onClick={onTurn90}>Turn 90°</Button>
      </div>
      <small className="tw:text-xs tw:text-dim">Drag the picture to move it, a corner to resize it, the round handle to turn it.
        {shared.length > 0 && ` Scene ${shared.join(' and ')} is in the same place and uses it too.`}
      </small>
      <div className="tw:flex tw:justify-end tw:gap-8">
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="go" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}
