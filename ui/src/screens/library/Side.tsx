/** What can be added where the library stands: a new asset, a file, a folder. */
import { memo, useState } from 'react';
import { Button, ConfirmDialog, SectionHeader, TextField, UploadButton } from '../../components';
import { addAsset, addFolder, assetsIn, CATEGORY, foldersOf, MADE, madeType, removeFolder, slug, type AssetType } from '../../model';
import { useFilm, useFilmActions, useFilmStore } from '../../state';
import { useFiles } from './files';
import type { Place } from './Tree';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A sound is kept as one, a file of a character's folder is something else that belongs to them. */
export function typeOfFile(cat: AssetType, sound: boolean): AssetType | string {
  if (sound && cat !== 'Sound' && cat !== 'Character' && cat !== 'Other') return "Put sounds in Sounds, or in a character's folder.";
  if (!sound && cat === 'Sound') return 'This folder takes sound files.';
  return sound ? 'Sound' : cat === 'Character' ? 'Other' : cat;
}

const AddFile = memo(({ cat, dir }: Place) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();

  async function add([file]: File[]) {
    const n = name.trim() || file!.name.replace(/\.[^.]+$/, '');
    if (store.get().project.assets.some((a) => a.n === n)) return setError('That name is already used. Choose another.');
    const t = typeOfFile(cat, file!.type.startsWith('audio'));
    if (t.includes(' ')) return setError(t);
    setBusy(true);
    try {
      const i = await files.upload(`${slug(CATEGORY[cat])}/${slug(dir)}`, file!, n + file!.name.slice(file!.name.lastIndexOf('.')));
      const fields = { t: t as AssetType, n, cat, dir, team: cat === 'Map' };
      film.change('Add file', (p) => addAsset(p, fields, [{ n: '', i }]).project);
      setName('');
      setError('');
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  }

  return (
    <div className="tw:grid tw:gap-8">
      <b>Add a file to {dir}</b>
      <TextField label="Name" maxLength={60} value={name} onChange={setName} data-rn="" />
      <p className="tw:m-0 tw:text-bad tw:empty:hidden" role="alert">
        {error}
      </p>
      <UploadButton label="Add file" accept="image/*,audio/*" disabled={busy} onFiles={(f) => void add(f)} data-rfile="" />
    </div>
  );
});

const NewFolder = memo(({ cat, onGo }: { cat: AssetType; onGo: (to: Place) => void }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();

  async function create() {
    const n = name.trim();
    if (!n) return setError('Give the folder a name.');
    if (foldersOf(store.get().project, cat).some((d) => slug(d) === slug(n))) return setError('That folder already exists.');
    try {
      await files.makeFolder(`${slug(CATEGORY[cat])}/${slug(n)}`);
    } catch (e) {
      return setError(message(e));
    }
    film.change('New folder', (p) => addFolder(p, cat, n));
    setName('');
    setError('');
    onGo({ cat, dir: n });
  }

  return (
    <form
      className="tw:grid tw:gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <b>New folder in {CATEGORY[cat]}</b>
      <TextField label="Folder name" maxLength={40} value={name} onChange={setName} data-fnm="" />
      <p className="tw:m-0 tw:text-bad tw:empty:hidden" role="alert">
        {error}
      </p>
      <Button type="submit" data-a="newdir">
        Create folder
      </Button>
    </form>
  );
});

const RemoveFolder = memo(({ cat, dir, onGo }: Place & { onGo: (to: Place) => void }) => {
  const [asked, ask] = useState(false);
  const film = useFilmActions();
  return (
    <>
      <Button icon="trash" onClick={() => ask(true)} data-a="deldir">
        Delete folder
      </Button>
      {asked && (
        <ConfirmDialog
          open
          title={`Delete the folder ${dir}?`}
          action={`Delete ${dir}`}
          danger
          onCancel={() => ask(false)}
          onConfirm={() => {
            film.change('Delete folder', (p) => removeFolder(p, cat, dir));
            onGo({ cat, dir: '' });
          }}
        />
      )}
    </>
  );
});

export const Side = memo(({ cat, dir, onGo, onNew }: Place & { onGo: (to: Place) => void; onNew: () => void }) => {
  const made = madeType(cat);
  const empty = useFilm((s) => !!dir && !assetsIn(s.project, cat, dir).length);
  const film = useFilm((s) => s.id);
  return (
    <aside className="tw:flex tw:flex-col tw:gap-18 tw:overflow-auto tw:px-16 tw:py-14">
      {made && !dir && (
        <Button variant="go" className="tw:w-full" onClick={onNew} data-a="newR">
          New {MADE[made].noun}
        </Button>
      )}
      {dir ? <AddFile key={`${cat}/${dir}`} cat={cat} dir={dir} /> : cat !== 'Character' && <NewFolder key={cat} cat={cat} onGo={onGo} />}
      {empty && <RemoveFolder cat={cat} dir={dir} onGo={onGo} />}
      <div>
        <SectionHeader title="On your disk" />
        <p className="tw:m-0 tw:text-xs tw:wrap-anywhere tw:text-dim">
          ComfyUI/input/storyboard/{film}/{slug(CATEGORY[cat])}/{dir ? `${slug(dir)}/` : ''}
        </p>
      </div>
    </aside>
  );
});
