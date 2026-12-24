/* What the frame uses, by type: the one references section, with the like-frames above the sound and the new and library choices. */
import { memo } from 'react';
import { LinkedAssets } from '../../components/organisms';
import type { AssetType } from '../../model';
import { useMore } from './more';
import { LikeFrames } from './LikeFrames';

/* a new asset can be made for these kinds only */
const NEW: AssetType[] = ['Character', 'Prop', 'Background'];

export const References = memo(function References({ id }: { id: number }) {
  const more = useMore();
  return (
    <LinkedAssets
      at={{ level: 'frame', id }}
      before={(type) => (type === 'Sound' ? <LikeFrames id={id} /> : undefined)}
      actions={(type, added) => [
        ...(NEW.includes(type) && more.newAsset ? [{ label: `New ${type.toLowerCase()}`, onClick: () => more.newAsset!(type, added) }] : []),
        ...(more.library ? [{ label: 'Library or file', onClick: () => more.library!(type, added) }] : []),
      ]}
    />
  );
});
