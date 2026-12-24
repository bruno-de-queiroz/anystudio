/*
 * The plain block room of a frame: which grey figure is which person, and which way each is turned.
 * A figure that was read from a picture under another name ("Mother") is one of the people of the
 * frame, or the model paints both.
 */
import { assetById, type Frame, type Project } from '../../../model/project';
import type { Asset } from '../../../model/types';
import { tallOf } from '../shared';
import type { BlockedFacts, PictureSource } from './types';

/** A figure of a frame: an asset id or the name it was read with, and its joints. */
interface Figure {
  n: string;
  j?: number[][];
}

const CHILD = /\b(child|kid|girl|boy|toddler|baby|daughter|son)\b/i;

const height = (f: Figure): number => {
  const y = (f.j ?? []).map((q) => q[1]!);
  return Math.max(...y) - Math.min(...y);
};

/** The figures of the frame's people, under their ids. Children go to children; spare figures are the biggest ones. */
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

/** Degrees a figure is turned, from the line of its shoulders. */
const turnOfFigure = (j: number[][]): number => (Math.atan2(j[2]![2]! - j[5]![2]!, j[5]![0]! - j[2]![0]!) * 180) / Math.PI;

/** A background whose picture was read as a 3D place. */
const isReal = (asset: Asset | undefined): boolean => !!asset?.states.some((s) => !!s.room && (s.room as { i?: string }).i === s.views[0]?.i);

/** The real place the frame stands in: the one its 3D stage names, if that picture has a 3D shape. */
export function realPlace(p: Project, frame: Frame): Asset | undefined {
  const named = (frame.stage as { n?: string } | undefined)?.n;
  const asset = named ? assetById(p, named) : undefined;
  return isReal(asset) ? asset : undefined;
}

/** Whether the frame is painted over a block model instead of a real place. */
export function isBlocked(p: Project, frame: Frame, assets: PictureSource[]): boolean {
  if (frame.geo) return true;
  const background = assets.find((a) => a.t === 'Background');
  const asset = background && assetById(p, background.id);
  /* older films mark a background that was made as a 3D room */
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
      /* a room without a shape of its own shows one block, the window */
      otherBlocks: geo ? !!geo.blocks?.length : true,
    },
  };
}
