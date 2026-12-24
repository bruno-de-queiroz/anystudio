import { useCallback, useEffect, useState } from 'react';
import type { FloorRoom } from '../../../lib/rooms';
import { loadPlan, startRoom, type LoadedPlan } from '../../../stage/plan';
import type { KeptRoom } from './draft';

export function usePlan(src: string, kept: KeptRoom) {
  const [room, setRoom] = useState(kept.get);
  const [loaded, setLoaded] = useState<LoadedPlan>();
  const [failed, setFailed] = useState(false);
  const width = room?.m ?? 0;

  const change = useCallback(
    (to: (room: FloorRoom) => FloorRoom) => {
      const now = kept.get();
      if (!now) return;
      const next = to(now);
      kept.set(next);
      setRoom(next);
    },
    [kept],
  );

  useEffect(() => {
    let gone = false;
    loadPlan(src, width).then(
      (got) => {
        if (gone) return;
        if (!kept.get()) {
          const first = startRoom(got.plan);
          kept.set(first);
          setRoom(first);
        }
        setLoaded(got);
        setFailed(false);
      },
      () => void (!gone && setFailed(true)),
    );
    return () => void (gone = true);
  }, [src, width, kept]);

  return { room, loaded, failed, change };
}
