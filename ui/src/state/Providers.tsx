import type { ReactNode } from 'react';
import type { Backend } from './backend';
import { FilmProvider } from './FilmProvider';
import { JobsProvider, type Finish } from './JobsProvider';
import type { Storage } from './jobs';
import { OverlayProvider } from './OverlayProvider';
import { SelectionProvider } from './SelectionProvider';
import type { Selection } from './selection';

interface Props {
  backend: Backend;
  finish: Finish;
  storage?: Storage;
  start?: Selection;
  children: ReactNode;
}

export function Providers({ backend, finish, storage = globalThis.localStorage, start, children }: Props) {
  return (
    <OverlayProvider>
      <SelectionProvider start={start}>
        <FilmProvider backend={backend}>
          <JobsProvider backend={backend} storage={storage} finish={finish}>
            {children}
          </JobsProvider>
        </FilmProvider>
      </SelectionProvider>
    </OverlayProvider>
  );
}
