import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Pressed } from 'react';
import { Button, Input, Segmented, Select } from '../../../components';
import type { FloorRoom, Furniture as Piece } from '../../../lib/rooms';
import { formatSize } from '../../../model';
import type { KeptRoom } from './draft';
import { Furniture } from './Furniture';
import { drawPlan, drawPreview, saysAbout, TOOLS, type Tool } from './planDraw';
import { dragged, keyed, pointOn, pressed } from './planMoves';
import { usePlan } from './usePlan';

const LENSES = [14, 18, 20, 24, 28, 35, 50].map((mm) => ({ value: String(mm), label: String(mm) }));
const CANVAS = 'tw:block tw:w-full tw:rounded-md tw:bg-field';
const LABEL = 'tw:inline-flex tw:items-center tw:gap-6 tw:text-dim';

interface Props {
  src: string;
  kept: KeptRoom;
  format: string | undefined;
  busy: boolean;
}

export const PlanRoom = memo(function PlanRoom({ src, kept, format, busy }: Props) {
  const { room, loaded, failed, change } = usePlan(src, kept);
  const [tool, setTool] = useState<Tool>('cam');
  const [typed, setTyped] = useState<string>();
  const map = useRef<HTMLCanvasElement>(null);
  const seen = useRef<HTMLCanvasElement>(null);
  const says = useRef<HTMLElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const added = useRef<number>(undefined);
  const stopDrag = useRef<() => void>(undefined);

  const draw = useCallback(
    (now: FloorRoom) => {
      if (!loaded || !map.current || !seen.current) return;
      const [w, h] = formatSize(format);
      drawPlan(map.current, loaded, now);
      drawPreview(seen.current, loaded, now, [w >> 1, h >> 1]);
      says.current!.textContent = saysAbout(loaded, now, tool);
    },
    [loaded, format, tool],
  );

  useEffect(() => {
    if (room) draw(room);
    if (says.current && (failed || !loaded)) says.current.textContent = failed ? 'This picture could not be read.' : 'Reading the plan';
  }, [room, draw, loaded, failed]);

  useEffect(() => {
    if (added.current === undefined) return;
    rows.current?.querySelector<HTMLInputElement>(`[data-rb="${added.current}"]`)?.focus();
    added.current = undefined;
  }, [room]);

  useEffect(() => () => stopDrag.current?.(), []);

  function down(e: Pressed<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    const start = kept.get();
    if (busy || !start || !loaded) return;
    e.preventDefault();
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    const from = pointOn(canvas, e);
    let now = pressed(start, tool, from);
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => draw(now));
    };
    const move = (m: PointerEvent) => {
      const next = dragged(start, tool, from, pointOn(canvas, m));
      if (!next) return;
      now = next;
      later();
    };
    const stop = () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      cancelAnimationFrame(frame);
    };
    const up = () => {
      stop();
      if (now === start) return;
      if (now.boxes.length > start.boxes.length) added.current = start.boxes.length;
      change(() => now);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    stopDrag.current = stop;
    later();
  }

  function key(e: KeyboardEvent) {
    const now = kept.get();
    const next = !busy && now && loaded && keyed(now, e.key, e.shiftKey, loaded.plan);
    if (!next) return;
    e.preventDefault();
    change(() => next);
  }

  const setPiece = useCallback((k: number, piece: Piece) => change((r) => ({ ...r, boxes: r.boxes.map((b, n) => (n === k ? piece : b)) })), [change]);
  const removePiece = useCallback((k: number) => change((r) => ({ ...r, boxes: r.boxes.filter((_, n) => n !== k) })), [change]);
  const takeWidth = () => {
    const m = Number(typed);
    if (typed !== undefined) change((r) => ({ ...r, m: m >= 2 ? m : 0 }));
    setTyped(undefined);
  };

  return (
    <div className="tw:mb-10" data-planroom="">
      <div className="tw:flex tw:min-h-30 tw:items-center tw:justify-between tw:gap-8 tw:text-sm tw:text-dim">
        <span>Camera on the floor plan</span>
        <small ref={says} id="rmh" />
      </div>
      <div className="tw:mt-6 tw:mb-8 tw:flex tw:flex-wrap tw:items-center tw:gap-x-14 tw:gap-y-8 tw:text-sm">
        <Segmented
          label="Tool"
          look="tools"
          value={tool}
          segments={TOOLS.map((t) => ({ ...t, props: { 'data-a': 'roomTool', 'data-t': t.id } }))}
          onChange={(t) => setTool(t as Tool)}
        />
        <label className={LABEL}>
          Lens
          <Select small className="tw:w-auto!" aria-label="Lens" options={LENSES} value={String(room?.mm ?? 20)} onChange={(mm) => change((r) => ({ ...r, mm: Number(mm) }))} data-rm="mm" />
          mm
        </label>
        <label className={LABEL} title="From the left end to the right end of the walls. Empty: judged by the outer walls">
          Width
          <Input
            small
            type="number"
            className="tw:w-76!"
            min={2}
            max={200}
            step={0.1}
            value={typed ?? (room?.m || '')}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={takeWidth}
            onKeyDown={(e) => e.key === 'Enter' && takeWidth()}
            data-rm="m"
          />
          m
        </label>
      </div>
      <div className="tw:grid tw:grid-cols-[repeat(auto-fit,minmax(260px,1fr))] tw:items-start tw:gap-10">
        <canvas
          ref={map}
          id="rmp"
          className={`${CANVAS} tw:cursor-crosshair tw:touch-none tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-acc`}
          tabIndex={0}
          role="img"
          aria-label="Floor plan with the camera. Arrow keys move the camera, with Shift they turn it."
          onPointerDown={down}
          onKeyDown={key}
        />
        <canvas ref={seen} id="rmv" className={CANVAS} role="img" aria-label="What the camera sees" />
      </div>
      {!!room?.boxes.length && (
        <div ref={rows} className="tw:mt-10 tw:grid tw:gap-6">
          {room.boxes.map((b, k) => (
            <Furniture key={k} index={k} piece={b} onChange={setPiece} onRemove={removePiece} />
          ))}
        </div>
      )}
      {!!room?.rub.length && (
        <Button className="tw:mt-10" onClick={() => change((r) => ({ ...r, rub: r.rub.slice(0, -1) }))} data-a="roomBack">
          Undo the last rub out
        </Button>
      )}
      <small className="tw:mt-8 tw:block tw:text-dim">
        The picture keeps the walls, windows and doors of the plan. A photo taken in another direction can pull its own view in: set that one to Only colours and materials.
      </small>
    </div>
  );
});
