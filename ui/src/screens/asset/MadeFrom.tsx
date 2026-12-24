import { useState } from 'react';
import { Dialog, IconButton, ReferenceList, SectionHeader, ZoomImage } from '../../components';
import { useFiles } from '../library/files';

interface Props {
  pics?: { i: string; name: string; note?: string }[];
}

/** The pictures that the shown version was made from. */
export function MadeFrom({ pics }: Props) {
  const files = useFiles();
  const [open, setOpen] = useState<string>();
  if (!pics) return null;
  if (!pics.length)
    return (
      <div data-made-from="">
        <SectionHeader title="References" />
        <small className="tw:text-xs tw:text-dim">None. It was made from the description.</small>
      </div>
    );
  return (
    <>
      <ReferenceList
        title="References"
        items={pics.map((p) => ({ id: p.i, name: p.name, image: files.src(p.i), notes: p.note ? [p.note] : undefined }))}
        onOpen={setOpen}
        data-made-from=""
      />
      {open && (
        <Dialog open onClose={() => setOpen(undefined)} title="Reference" size="view" tools={<IconButton icon="x" label="Close" onClick={() => setOpen(undefined)} />} data-dialog="reference">
          <ZoomImage src={files.src(open)} alt="Reference" />
        </Dialog>
      )}
    </>
  );
}
