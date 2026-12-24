/** Where an asset is kept in the library. `cat`, `dir` and the empty folders are kept in the file beside the model's own fields. */
import { CATEGORY } from './assetTypes';
import type { Project } from './project';
import type { Asset, AssetType } from './types';

type Kept = Asset & { cat?: AssetType; dir?: string };
type Empty = [AssetType, string][];

export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';
export const categoryOf = (a: Asset): AssetType => (a as Kept).cat || a.t;
export const folderOf = (a: Asset): string => (a as Kept).dir || a.n;
/** The folder on disk of an asset, inside the film's folder. */
export const diskFolder = (a: Asset) => `${slug(CATEGORY[categoryOf(a)])}/${slug(folderOf(a))}`;

const emptyOf = (p: Project): Empty => (p as { empty?: Empty }).empty ?? [];

export const assetsIn = (p: Project, cat: AssetType, dir: string) =>
  p.assets.filter((a) => categoryOf(a) === cat && folderOf(a) === dir);

export function foldersOf(p: Project, cat: AssetType): string[] {
  const used = p.assets.filter((a) => categoryOf(a) === cat).map(folderOf);
  const empty = emptyOf(p).filter((e) => e[0] === cat).map((e) => e[1]);
  return [...new Set([...used, ...empty])].sort();
}

export const addFolder = (p: Project, cat: AssetType, dir: string): Project =>
  ({ ...p, empty: [...emptyOf(p), [cat, dir]] }) as Project;

/** Only the entry of an empty folder; a folder with assets stays. */
export const removeFolder = (p: Project, cat: AssetType, dir: string): Project =>
  ({ ...p, empty: emptyOf(p).filter((e) => e[0] !== cat || e[1] !== dir) }) as Project;

/** Another folder; the one that is left stays in the list as an empty one. */
export function moveToFolder(p: Project, assetId: string, cat: AssetType, dir: string): Project {
  const was = p.assets.find((a) => a.id === assetId)!;
  const next = { ...p, assets: p.assets.map((a) => (a.id === assetId ? { ...a, cat, dir } : a)) };
  const left = categoryOf(was);
  const name = folderOf(was);
  return assetsIn(next, left, name).length || foldersOf(next, left).includes(name) ? next : addFolder(next, left, name);
}
