/** The question before an asset goes, with all its views and versions. */
import { ConfirmDialog } from '../../components';
import { filesIn, framesUsing, removeAsset, unusedFiles, type Id } from '../../model';
import { useAsset, useFilm, useFilmActions, useFilmStore, useJobs, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';
import { BUSY, outdate } from './changes';

const list = (n: number[]) => n.join(', ').replace(/, ([^,]*)$/, ' and $1');

export function DeleteAsset({ id, onClose, onDeleted }: { id: Id; onClose: () => void; onDeleted?: () => void }) {
  const asset = useAsset(id);
  const numbers = useFilm((s) => {
    const used = new Set(framesUsing(s.project, id).map((f) => f.id));
    return s.project.frames.flatMap((f, k) => (used.has(f.id) ? [k + 1] : []));
  });
  const busy = useJobs((jobs) => jobs.some((j) => j.kind !== 'look'));
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();
  const { toast } = useOverlayActions();
  if (!asset) return null;

  const own = filesIn(asset);
  const views = asset.states.reduce((sum, s) => sum + s.views.length + (s.vers?.length ?? 0), 0);
  async function remove() {
    if (busy) return;
    const name = asset!.n;
    // for good: no undo brings it back, because its files are deleted
    film.result((p) => removeAsset(outdate(p, id), id));
    onClose();
    onDeleted?.();
    await film.flush();
    const wrong = await files.remove(unusedFiles(store.get().project, own));
    toast({ text: `${name} is deleted.${wrong}`, bad: !!wrong });
  }

  return (
    <ConfirmDialog open title={`Delete ${asset.n}?`} action={`Delete ${asset.n}`} danger onConfirm={() => void remove()} onCancel={onClose} error={busy ? BUSY : undefined} data-dialog="delete-asset">
      <p>
        {asset.t === 'Sound' ? 'The sound is' : views > 1 ? 'The asset, all its views and all its versions are' : 'The asset and its picture are'} deleted from this computer ({own.length} {own.length === 1 ? 'file' : 'files'}). It can't be undone.
      </p>
      {numbers.length > 0 && (
        <p>
          It is taken out of {numbers.length > 1 ? 'frames' : 'frame'} {list(numbers)}. Pictures of these frames stay until you make them again.
        </p>
      )}
    </ConfirmDialog>
  );
}
