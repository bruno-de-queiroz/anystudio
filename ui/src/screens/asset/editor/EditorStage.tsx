import { useState, type ReactNode } from 'react';
import { Tabs, ZoomImage } from '../../../components';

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
  onCamera: (open: boolean) => void;
}

export function EditorStage({ src, alt, empty, busy, camera, onCamera }: Props) {
  const [view, setView] = useState('picture');
  const picture = <ZoomImage className="tw:h-[46vh]" src={src} alt={alt} empty={empty} busy={busy} />;
  if (!camera) return picture;
  return (
    <div>
      <Tabs label="View" look="plain" tabs={VIEWS} value={view} onChange={(id) => {
          setView(id);
          onCamera(id === 'camera');
        }} />
      {view === 'picture' ? (
        picture
      ) : (
        <>
          {camera}
          {busy}
        </>
      )}
    </div>
  );
}
