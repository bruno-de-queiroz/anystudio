import { cx } from '../../components';
import {
  curveEndLabels, curveSamplePoints, handleTip, isInnerPoint, MAX_DOUBLINGS, PLOT_PADDING_PX, pointValueText,
  type Curve, type FlowMode,
} from '../../lib/flow';

export interface PlotProps {
  curve: Curve;
  mode: FlowMode;
  width: number;
  height: number;
  edges: number[];
  selected: number | null;
  ends: boolean;
}

export function Plot({ curve, mode, width: w, height: h, edges, selected, ends }: PlotProps) {
  const px = (x: number) => x * w;
  const py = (y: number) => h / 2 - (y / MAX_DOUBLINGS) * (h / 2 - PLOT_PADDING_PX);
  const line = curveSamplePoints(curve).map((q) => `${px(q.x).toFixed(1)},${py(q.y).toFixed(1)}`).join(' ');
  const labels = curveEndLabels(mode);
  const chosen = selected === null ? undefined : curve[selected];
  return (
    <>
      <rect width={w} height={h} rx={6} fill="#1e1e20" />
      {[1, -1, 0].map((y) => (
        <line key={y} x1={0} x2={w} y1={py(y)} y2={py(y)} className={y ? 'tw:stroke-line' : 'tw:stroke-edge'} />
      ))}
      {ends && (
        <>
          <text x={8} y={14} className="tw:fill-dim tw:text-[11px]">{labels[0]}</text>
          <text x={8} y={h - 6} className="tw:fill-dim tw:text-[11px]">{labels[1]}</text>
        </>
      )}
      {edges.map((x, i) => (
        <line key={i} x1={px(x)} x2={px(x)} y1={0} y2={h} className="tw:stroke-line" strokeDasharray="2 4" />
      ))}
      <polygon points={`0,${py(0)} ${line} ${w},${py(0)}`} className="tw:fill-acc" fillOpacity={0.08} />
      <polyline points={line} fill="none" className="tw:stroke-acc" strokeWidth={2} />
      <polyline points={line} fill="none" stroke="transparent" strokeWidth={18} className="tw:cursor-copy" data-line="" />
      {chosen &&
        (['a', 'b'] as const).map((k) => {
          const tip = handleTip(chosen, k);
          return tip && (
            <g key={k}>
              <line x1={px(chosen.x)} y1={py(chosen.y)} x2={px(tip.x)} y2={py(tip.y)} className="tw:stroke-dim" />
              <rect x={px(tip.x) - 4} y={py(tip.y) - 4} width={8} height={8} rx={1.5} className="tw:cursor-grab tw:fill-bg tw:stroke-ink" data-h={`${selected}${k}`} />
            </g>
          );
        })}
      {curve.map((q, i) => {
        const inner = isInnerPoint(curve, i);
        const at = { cx: Math.min(Math.max(px(q.x), 7), w - 7), cy: py(q.y) };
        return (
          <g key={i} className="tw:group/pt">
            <circle {...at} r={13} fill="transparent" data-p={i} className={inner ? 'tw:cursor-grab' : 'tw:cursor-ns-resize'}>
              <title>{inner ? 'Click to remove, drag to move' : 'Drag up or down'}</title>
            </circle>
            <circle
              {...at}
              r={7}
              data-p={i}
              tabIndex={0}
              role="slider"
              aria-label={`Point ${i + 1}`}
              aria-valuemin={-2}
              aria-valuemax={2}
              aria-valuenow={Number(q.y.toFixed(2))}
              aria-valuetext={pointValueText(q.y, mode)}
              strokeWidth={2}
              className={cx(
                'tw:pointer-events-none tw:fill-acc tw:outline-none tw:group-hover/pt:stroke-ink tw:focus-visible:stroke-ink tw:focus-visible:stroke-3',
                i === selected ? 'tw:stroke-ink' : 'tw:stroke-bg',
              )}
            />
          </g>
        );
      })}
    </>
  );
}
