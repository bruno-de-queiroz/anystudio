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
}

export function EditorStage({ src, alt, empty, busy, camera, ratio, onCamera }: Props) {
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
      {shown}
    </div>
  );
}
