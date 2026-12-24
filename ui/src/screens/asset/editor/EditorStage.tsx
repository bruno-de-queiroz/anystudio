import { useState, type ReactNode } from 'react';
import { StageSize, Tabs, ZoomImage } from '../../../components';
import { EDITOR_STAGE } from './stage-size';

const VIEWS = [
  { id: 'picture', label: 'Picture', icon: 'image' as const },
  { id: 'camera', label: 'Camera', icon: 'camera' as const },
];

interface Props {
  src?: string;
  alt: string;
  empty: string;
  busy?: ReactNode;
  camera?: ReactNode;
  ratio?: number;
  onCamera: (open: boolean) => void;
  beside?: ReactNode;
}

export function EditorStage({ src, alt, empty, busy, camera, ratio, onCamera, beside }: Props) {
  const [view, setView] = useState('picture');
  const shown =
    camera && view === 'camera' ? (
      <>
        {camera}
        {busy}
      </>
    ) : (
      <StageSize most={EDITOR_STAGE} ratio={ratio}>
        <ZoomImage className="tw:h-full tw:min-h-0!" src={src} alt={alt} empty={empty} busy={busy} />
      </StageSize>
    );
  return (
    <div>
      {camera && (
        <Tabs
          label="View"
          look="plain"
          tabs={VIEWS}
          value={view}
          onChange={(id) => {
            setView(id);
            onCamera(id === 'camera');
          }}
        />
      )}
      {beside ? (
        <div className="tw:grid tw:grid-cols-2 tw:gap-28 tw:max-[900px]:grid-cols-1">
          <div className="tw:min-w-0">{shown}</div>
          <div className="tw:-m-4 tw:max-h-[calc(46vh+62px)] tw:min-w-0 tw:overflow-auto tw:p-4 tw:pr-14">{beside}</div>
        </div>
      ) : (
        shown
      )}
    </div>
  );
}
