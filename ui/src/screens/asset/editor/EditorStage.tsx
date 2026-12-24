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
  beside?: ReactNode;
}

export function EditorStage({ src, alt, empty, busy, camera, onCamera, beside }: Props) {
  const [view, setView] = useState('picture');
  const zoom = <ZoomImage className="tw:h-[46vh]" src={src} alt={alt} empty={empty} busy={busy} />;
  const picture = beside ? (
    <div className="tw:grid tw:grid-cols-2 tw:gap-28 tw:max-[900px]:grid-cols-1">
      <div className="tw:min-w-0">{zoom}</div>
      <div className="tw:-m-4 tw:max-h-[calc(46vh+62px)] tw:min-w-0 tw:overflow-auto tw:p-4 tw:pr-14">{beside}</div>
    </div>
  ) : (
    zoom
  );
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
