import { memo, useState } from 'react';
import { Dialog, IconButton, ReferenceList, SectionHeader, ZoomImage } from '../../components';
import type { View } from '../../model';
import { useFiles } from '../library/files';

/** The pictures that the shown version was made from. */
export const MadeFrom = memo(({ made }: { made: View['made'] }) => {
  const files = useFiles();
  const [open, setOpen] = useState<string>();
  if (!made?.pics) return null;
  if (!made.pics.length)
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
        items={made.pics.map((p) => ({ id: p.i, name: p.use, image: files.src(p.i), notes: p.as === 'look' ? ['Only colours and materials'] : undefined }))}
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
});
