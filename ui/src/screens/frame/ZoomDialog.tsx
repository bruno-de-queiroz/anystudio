import { useState } from 'react';
import { Button, Dialog, IconButton, ZoomImage } from '../../components';
import { unusedFiles, versionsOf } from '../../model';
import { shallow, useFileSrc, useFilmStore } from '../../state';
import { MadeFrom } from '../asset/MadeFrom';
import { useF } from './data';
import { useVersions } from './useVersions';

export function ZoomDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const src = useFileSrc();
  const vers = useF(id, versionsOf, shallow) ?? [];
  const img = useF(id, (f) => f.img);
  const used = useF(id, (f) => f.used);
  const store = useFilmStore();
  const [picked, setPicked] = useState<number | null>(null);
  const n = Math.min(picked ?? Math.max(0, vers.indexOf(img ?? '')), vers.length - 1);
  const { use, ask, dialog } = useVersions(id);
  if (!vers[n]) return null;
  const pics = used?.[vers[n]!];
  const gone = pics && unusedFiles(store.get().project, pics.map((p) => p.i));
  return (
    <Dialog open onClose={onClose} label="Frame picture" size="view">
      <div className="tw:mb-10 tw:flex tw:items-center tw:gap-8">
        {vers.length > 1 && (
          <>
            <IconButton icon="left" label="Previous version" disabled={!n} onClick={() => setPicked(n - 1)} />
            <span>
              Version {n + 1} of {vers.length}
              {vers[n] === img ? ', in use' : ''}
            </span>
            <IconButton icon="right" label="Next version" disabled={n === vers.length - 1} onClick={() => setPicked(n + 1)} />
          </>
        )}
        <span className="tw:flex-1" />
        {vers[n] !== img && (
          <Button variant="go" onClick={() => (use(vers[n]!), onClose())} data-a="zoomUse">
            Use this version
          </Button>
        )}
        {vers.length > 1 && (
          <>
            <IconButton icon="trash" label="Delete this version" onClick={() => ask([vers[n]!])} data-a="delVz" />
            <IconButton icon="sweep" label="Delete all previous versions" onClick={() => ask(vers.filter((i) => i !== img))} data-a="delVs" />
          </>
        )}
        <IconButton icon="x" label="Close" onClick={onClose} />
      </div>
      <ZoomImage src={src(vers[n])} alt="Frame picture" />
      <div className="tw:mt-12 tw:max-h-[24vh] tw:shrink-0 tw:overflow-auto">
        <MadeFrom pics={pics?.map((p) => ({ i: p.i, name: p.n, note: gone!.includes(p.i) ? 'No longer in the film' : undefined }))} />
      </div>
      {dialog}
    </Dialog>
  );
}
