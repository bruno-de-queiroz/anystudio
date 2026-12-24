import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { createFilm, filmContents, filmsQuery, type FilmContents, type FilmInfo } from '../api';
import { Button, Dialog, Field, IconButton, Select, TextField } from '../components';
import { formatLabel, FORMATS } from '../model';
import { emptyProject, useFilm, useJobs, useOverlayActions } from '../state';
import { useShellActions } from './ShellProvider';

const OPTIONS = Object.keys(FORMATS).map((value) => ({ value, label: formatLabel(value) }));

const count = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');

export function deleteText(c: FilmContents): string {
  const assets = c.assets === 1 ? '1 picture or sound' : c.assets ? `${c.assets} pictures and sounds` : '';
  const parts = [assets, count(c.clips, 'clip'), count(c.films, 'finished film')].filter(Boolean);
  const listed = parts.length ? `: its storyboard, ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ' and its storyboard';
  const mb = c.size / 1e6;
  return `This deletes the whole film${listed} (${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB). It can't be undone.`;
}

export function Films({ onClose }: { onClose: () => void }) {
  const { data: films } = useQuery(filmsQuery());
  const queries = useQueryClient();
  const open = useFilm((s) => s.id);
  const busy = useJobs((jobs) => jobs.length > 0);
  const overlay = useOverlayActions();
  const shell = useShellActions();
  const [name, setName] = useState('');
  const [format, setFormat] = useState<string | null>(null);
  const [error, setError] = useState('');
  const said = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  async function openIt(id: string) {
    try {
      await shell.open(id);
      onClose();
    } catch (e) {
      said(e);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!format) return setError('Choose a format for the film.');
    try {
      const p = emptyProject();
      const { id } = await createFilm(name, { ...p, film: { ...p.film, format } });
      void queries.invalidateQueries({ queryKey: filmsQuery().queryKey });
      await openIt(id);
    } catch (x) {
      said(x);
    }
  }

  async function ask(film: FilmInfo) {
    if (film.id === open && busy) return setError('Something is still being made for this film. Stop it or wait, then delete the film.');
    try {
      const contents = await filmContents(film.id);
      overlay.open('confirm', {
        title: `Delete ${film.name}?`,
        action: 'Delete film',
        danger: true,
        lines: [deleteText(contents), 'All characters, places and other assets of this film go too. Other films keep theirs.'],
        run: () => shell.remove(film.id),
      });
    } catch (e) {
      said(e);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Films" data-dialog="films">
      {open !== null && <IconButton icon="x" label="Close" onClick={onClose} className="tw:absolute tw:top-12 tw:right-12" data-a="close" />}
      <ul className="tw:m-0 tw:mb-20 tw:list-none tw:p-0">
        {films?.map((f) => (
          <li key={f.id} className="tw:flex tw:items-center tw:gap-4">
            <Button
              variant="bare"
              className={`tw:flex tw:min-w-0 tw:flex-1 tw:justify-between tw:gap-8 tw:text-ink! ${f.id === open ? 'tw:bg-field!' : ''}`}
              onClick={() => openIt(f.id)}
              data-a="openFilm"
              data-id={f.id}
            >
              <span className="tw:truncate">{f.name}</span>
              <span className="tw:text-xs tw:text-dim">{new Date(f.changed * 1000).toLocaleDateString()}</span>
            </Button>
            <IconButton icon="trash" label={`Delete ${f.name}`} onClick={() => ask(f)} data-a="delFilm" data-id={f.id} />
          </li>
        ))}
        {films?.length === 0 && <li className="tw:text-dim">No films yet.</li>}
      </ul>
      <form onSubmit={create}>
        <TextField label="New film" value={name} onChange={setName} maxLength={80} placeholder="Working title" autoComplete="off" data-new-film="" />
        <div className="tw:mt-12">
          <Field label="Format">
            <Select aria-label="Format" options={OPTIONS} value={format} onChange={setFormat} placeholder="Choose a format" data-a="fmt" />
          </Field>
        </div>
        <p className="tw:text-bad" role="alert">
          {error}
        </p>
        <div className="tw:flex tw:justify-end">
          <Button type="submit" variant="go" data-a="createFilm">
            Create film
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
