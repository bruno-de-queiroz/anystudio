import { resolve } from '../../../model/links';
import { assetById, type Frame, type Project } from '../../../model/project';
import type { Asset } from '../../../model/types';
import { closedRoom } from '../../stage/panorama';
import { tallOf } from '../shared';
import type { BlockedFacts, PictureSource } from './types';

interface Figure {
  n: string;
  j?: number[][];
}

const CHILD = /\b(child|kid|girl|boy|toddler|baby|daughter|son)\b/i;

const height = (f: Figure): number => {
  const y = (f.j ?? []).map((q) => q[1]!);
  return Math.max(...y) - Math.min(...y);
};

export function paired(p: Project, frame: Frame, people: PictureSource[]): Figure[] {
  const figs = (frame.figs as Figure[] | undefined) ?? [];
  const isPerson = (n: string) => people.some((a) => a.id === n);
  const mine = figs.filter((x) => isPerson(x.n) || !assetById(p, x.n));
  const left = people.filter((a) => !mine.some((x) => x.n === a.id)).sort((a, b) => tallOf(a) - tallOf(b));
  const grown = (x: Figure) => (CHILD.test(x.n) ? 0 : 1);
  const open = mine.filter((x) => !isPerson(x.n)).sort((a, b) => grown(a) - grown(b) || height(a) - height(b));
  const takers = open.length > left.length ? open.slice(open.length - left.length) : open;
  const pair = new Map(takers.map((x, i) => [x, left[i]?.id]));
  return mine.map((x) => (pair.get(x) ? { ...x, n: pair.get(x)! } : x));
}

const turnOfFigure = (j: number[][]): number => (Math.atan2(j[2]![2]! - j[5]![2]!, j[5]![0]! - j[2]![0]!) * 180) / Math.PI;

const isReal = (asset: Asset | undefined): boolean => !!asset?.states.some((s) => !!s.room && (s.room as { i?: string }).i === s.views[0]?.i);

export function realPlace(p: Project, frame: Frame): Asset | undefined {
  const named = (frame.stage as { n?: string } | undefined)?.n;
  const asset = named ? assetById(p, named) : undefined;
  return isReal(asset) ? asset : undefined;
}

/** The place of this frame has a panorama, or gets one. */
export function hasPanorama(p: Project, frame: Frame): boolean {
  if (frame.stage && !(frame.stage as { n?: string }).n) return false;
  const state = resolve(p, { level: 'frame', id: frame.id }).find((r) => r.asset.t === 'Background')?.state;
  const room = state?.room as { i?: string; geo?: Parameters<typeof closedRoom>[0] } | undefined;
  return !!room?.geo && room.i === state!.views[0]?.i && closedRoom(room.geo);
}

export function isBlocked(p: Project, frame: Frame, assets: PictureSource[]): boolean {
  if (frame.geo) return true;
  const background = assets.find((a) => a.t === 'Background');
  const asset = background && assetById(p, background.id);
  if ((asset as { d3?: unknown } | undefined)?.d3) return true;
  return !realPlace(p, frame) && !!(frame.stage as { mine?: unknown } | undefined)?.mine;
}

export function figureFacts(p: Project, frame: Frame, assets: PictureSource[]): { turns: Record<string, number>; blocked?: BlockedFacts } {
  const people = assets.filter((a) => a.t === 'Character');
  const figs = paired(p, frame, people);
  const turns = Object.fromEntries(figs.flatMap((x) => (x.j && x.j.length > 5 ? [[x.n, turnOfFigure(x.j)]] : [])));
  if (!isBlocked(p, frame, assets)) return { turns };
  const geo = frame.geo as { blocks?: unknown[] } | undefined;
  return {
    turns,
    blocked: {
      figures: figs.map((x) => assetById(p, x.n)?.n ?? x.n),
      otherBlocks: geo ? !!geo.blocks?.length : true,
    },
  };
}
