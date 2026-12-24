/** An asset for who asked: one of the film's, one from a file, or a new one in the editor. It gives it back. */
import { useState } from 'react';
import { upload } from '../api';
import { AssetPicker, Dialog, TextField, UploadButton } from '../components';
import { newFolder } from '../make/found';
import type { Choose as Props } from '../make/more';
import { AssetEditor } from '../screens/asset/editor/AssetEditor';
import { addAsset, type AssetType } from '../model';
import { useFileSrc, useFilm, useFilmActions, useFilmStore, useOverlayActions } from '../state';

export function Choose({ type, fresh, done, onClose }: Props & { onClose: () => void }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const assets = useFilm((s) => s.project.assets);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const kind = type as AssetType;
  const states = assets
    .filter((a) => a.t === kind)
    .flatMap((a) => a.states.map((s) => ({ id: `${a.id}/${s.id}`, name: a.states.length > 1 ? `${a.n}, ${s.n}` : a.n, src: src(s.views[0]?.i) })));
  const pick = (asset: string, state?: string) => {
    done(asset, state);
    onClose();
  };
  const add = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    try {
      const n = name.trim() || file.name.replace(/\.[^.]+$/, '');
      const i = await upload(store.get().id!, newFolder(kind, n), file, file.name);
      let made = '';
      film.change('Add asset', (p) => {
        const out = addAsset(p, { t: kind, n }, [{ n: '', i, ...(kind === 'Character' ? { multi: '' as const } : {}) }]);
        made = out.id;
        return out.project;
      });
      pick(made);
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  if (fresh)
    return (
      <Dialog open onClose={onClose} label={`New ${type.toLowerCase()}`} size="full" data-dialog="choose">
        <AssetEditor type={kind} onBack={(made) => (made ? pick(made) : onClose())} />
      </Dialog>
    );
  const title = 'Library or file';
  return (
    <Dialog open onClose={onClose} label={title} data-dialog="choose">
      <div className="tw:grid tw:gap-12">
        <b>{title}</b>
        <AssetPicker assets={states} onPick={(id) => pick(...(id.split('/') as [string, string]))} />
        <TextField label="Name" value={name} maxLength={60} onChange={setName} data-new-asset="" />
        <UploadButton label="Add a file" disabled={busy} onFiles={(f) => void add(f)} data-a="newAssetFile" />
      </div>
    </Dialog>
  );
}
