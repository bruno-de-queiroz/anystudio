import { memo } from 'react';
import { LinkedAssets } from '../../components/organisms';
import { LikeFrames } from './LikeFrames';

export const References = memo(function References({ id }: { id: number }) {
  return <LinkedAssets at={{ level: 'frame', id }} before={(type) => (type === 'Sound' ? <LikeFrames id={id} /> : undefined)} />;
});
