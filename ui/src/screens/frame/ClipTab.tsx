/* The clip of this frame. The panel is the clip screen; a frame that continues a clip shows its next-frame panel. */
import { memo } from 'react';
import { ClipScreen } from '../clip';
import { useF } from './data';
import { NextPanel } from './NextPanel';

export const ClipTab = memo(function ClipTab({ id }: { id: number }) {
  const next = useF(id, (f) => !!f.next);
  return next ? <NextPanel id={id} /> : <ClipScreen frame={id} />;
});
