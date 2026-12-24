/** An asset as a tile. */
import type { TileInfo } from '../../components';
import type { Asset } from '../../model';

export function tileOf(asset: Asset, src: (path?: string) => string | undefined, notes?: string[]): TileInfo {
  const main = asset.states[0]!.views[0];
  const sound = asset.t === 'Sound';
  return {
    id: asset.id,
    name: asset.n,
    image: sound ? undefined : src(main?.i),
    sheet: asset.t === 'Character' && !!main && main.multi !== '',
    sound,
    notes,
  };
}

export function kindOf(asset: Asset): string {
  const main = asset.states[0]!.views[0];
  if (asset.t === 'Character') return main?.multi === '' ? 'Character, one picture' : 'Character sheet';
  if (asset.t === 'Prop' && (main?.made as { sheet?: unknown } | undefined)?.sheet) return 'Prop sheet';
  return asset.t;
}
