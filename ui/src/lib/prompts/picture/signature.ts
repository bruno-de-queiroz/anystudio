/*
 * Whether a frame's picture is out of date: its signature changes when anything it is made from
 * changes. It is the number the app wrote, so that the pictures of an older film stay up to date.
 */
import { assetById, type Frame, type Project } from '../../../model/project';
import { plateKey } from '../../stage/camera';
import { hash } from '../../stage/hash';
import { isBlocked, paired, realPlace } from './figures';
import { framePicture } from './frame';
import { frameInput } from './from-model';
import type { Model } from './types';

interface Stage {
  who?: Record<string, { x?: number; y?: number; z?: number; t?: number; h?: number; ps?: string; j?: unknown }>;
  plate?: { k?: number; r?: number };
}

/** The joints of the figures of a blocked room, or whether one plain figure stands in it. */
function figuresOf(p: Project, frame: Frame, people: ReturnType<typeof frameInput>['assets']): unknown {
  const figures = paired(p, frame, people);
  return figures.length ? figures.map((x) => x.j) : people.length > 0;
}

/** What the 3D stage adds: who stands where, and the number of the finished place. The old app named assets by name. */
function stageParts(p: Project, frame: Frame, format: string): unknown[] {
  const place = realPlace(p, frame);
  if (!place) return [];
  const stage = frame.stage as Stage;
  const name = (id: string) => assetById(p, id)?.n ?? id;
  const who = Object.entries(stage.who ?? {}).map(([id, { x, y, z, t, h, ps, j }]) => [name(id), x, y, z, t, h, ps, j]);
  const parts: unknown[] = [JSON.stringify([place.n, who])];
  const file = place.states[0]!.views[0]!.i;
  if (stage.plate?.r && stage.plate.k === plateKey({ id: file }, frame.cam as Parameters<typeof plateKey>[1], format)) parts.push(stage.plate.r);
  return parts;
}

/** `model` is the one the film paints with, when it is about to be changed. */
export function pictureSignature(p: Project, frameId: number, model?: Model): number {
  const frame = p.frames.find((f) => f.id === frameId)!;
  const film = p.film as { format?: string; moved?: Record<string, string> };
  const format = film.format ?? '16:9';
  const input = frameInput(p, frameId);
  const f = model ? { ...input, model } : input;
  const text = framePicture(f, 'main');
  const files = text.images.map((x) => (typeof x.i === 'string' ? film.moved?.[x.i] || x.i : x.i));
  const figures = isBlocked(p, frame, f.assets) && frame.figs ? figuresOf(p, frame, f.assets.filter((a) => a.t === 'Character')) : 0;
  const geo = frame.geo ? [hash(JSON.stringify(frame.geo))] : [];
  return hash(text.text + JSON.stringify([files, frame.cam, format, figures, ...geo, ...stageParts(p, frame, format)]));
}
