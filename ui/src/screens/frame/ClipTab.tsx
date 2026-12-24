import { memo } from 'react';
import { ClipScreen } from '../clip';
import { useF } from './data';
import { useMore } from './more';
import { NextPanel } from './NextPanel';

export const ClipTab = memo(function ClipTab({ id }: { id: number }) {
  const next = useF(id, (f) => !!f.next);
  const { continueClip, changeEnd } = useMore();
  return next ? <NextPanel id={id} /> : <ClipScreen frame={id} continueClip={continueClip} changeEnd={changeEnd} />;
});
