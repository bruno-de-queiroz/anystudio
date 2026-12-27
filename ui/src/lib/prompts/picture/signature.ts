import { assetById, type Frame, type Project } from '../../../model/project';
import { plateKey } from '../../stage/camera';
import { hash } from '../../stage/hash';
import { pinned } from '../../stage/roomProps';
import { isBlocked, paired, realPlace } from './figures';
import { framePicture } from './frame';
import { frameInput } from './from-model';
import type { Model } from './types';

interface Stage {
  who?: Record<string, { x?: number; y?: number; z?: number; t?: number; h?: number; ps?: string; j?: unknown }>;
  plate?: { k?: number; r?: number };
}

function figuresOf(p: Project, frame: Frame, people: ReturnType<typeof frameInput>['assets']): unknown {
  const figures = paired(p, frame, people);
  return figures.length ? figures.map((x) => x.j) : people.length > 0;
}

function stageParts(p: Project, frame: Frame, format: string): unknown[] {
  const place = realPlace(p, frame);
  if (!place) return [];
  const stage = frame.stage as Stage;
  const name = (id: string) => assetById(p, id)?.n ?? id;
  const who = Object.entries(stage.who ?? {}).map(([id, { x, y, z, t, h, ps, j }]) => [name(id), x, y, z, t, h, ps, j]);
  const parts: unknown[] = [JSON.stringify([place.n, who])];
  const { views, room } = place.states[0]! as { views: { i: string }[]; room?: { pano?: string; sharp?: string } };
  if (stage.plate?.r && stage.plate.k === Number(plateKey({ id: views[0]!.i, pano: room?.pano, sharp: room?.sharp, props: pinned(p.assets, place.states[0]) }, frame.cam as Parameters<typeof plateKey>[1], format))) parts.push(stage.plate.r);
  return parts;
}

export function pictureSignature(p: Project, frameId: number, model?: Model): number {
  const frame = p.frames.find((f) => f.id === frameId)!;
  const film = p.film as { format?: string; moved?: Record<string, string> };
  const format = film.format ?? '16:9';
  const input = frameInput(p, frameId);
  const f = model ? { ...input, model } : input;
  const text = framePicture(f, 'main');
  const files = text.images.map((x) => (typeof x.i === 'string' ? film.moved?.[x.i] || x.i : x.i));
  const figures = isBlocked(p, frame, f.assets) && frame.figs ? figuresOf(p, frame, f.assets.filter((a) => a.t === 'Character')) : 0;
  const strong = f.assets.flatMap((a) => (a.mood && a.strong !== undefined ? [a.n, a.strong] : []));
  const notes = realPlace(p, frame) ? f.standing.flatMap(({ n, how }) => (how.trim() ? [n, how.trim()] : [])) : [];
  const geo = frame.geo ? [hash(JSON.stringify(frame.geo))] : [];
  return hash(text.text + JSON.stringify([files, frame.cam, format, figures, ...geo, ...strong, ...notes, ...stageParts(p, frame, format)]));
}
