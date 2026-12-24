/* Dragging the floor plan on the map. The pointer moves write the group's transform straight to the DOM; React draws the plan again only at the end, as one step. */
import type { PointerEvent as ReactPointerEvent } from 'react';
import { dragPlan, handleOf, screenToMetres, type PlanPose, type PlanView } from '../../lib/plan';
import { planTransform, MAP_SIZE } from './planGeometry';

export interface DragContext {
  svg: SVGSVGElement;
  pose: PlanPose;
  view: PlanView;
  commit: (pose: PlanPose) => void;
}

export function beginPlanDrag(e: ReactPointerEvent<SVGElement>, ctx: DragContext): void {
  const handle = handleOf((e.target as SVGElement).dataset.pl);
  if (!handle || e.button) return;
  const group = ctx.svg.querySelector<SVGGElement>('[data-plan]');
  if (!group) return;
  e.preventDefault();
  const base = group.getAttribute('transform') ?? '';
  const box = ctx.svg.getBoundingClientRect();
  const screen = { left: box.left, top: box.top, width: box.width, height: box.height };
  const at = (x: number, y: number) => screenToMetres(x, y, screen, MAP_SIZE, ctx.view);
  const origin = ctx.pose;
  const start = at(e.clientX, e.clientY);
  let last = origin;

  const move = (ev: PointerEvent) => {
    last = { ...origin, ...dragPlan(handle, origin, start, at(ev.clientX, ev.clientY)) };
    group.setAttribute('transform', planTransform(last, ctx.view, last.w / origin.w));
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    // React's last drawing is the base: put it back before the store says what changed
    group.setAttribute('transform', base);
    if (last !== origin) ctx.commit(last);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
