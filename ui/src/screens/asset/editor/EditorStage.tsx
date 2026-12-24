/** The large picture of the editor, or the camera in the 3D view, where the app gives one. */
import { useState, type ReactNode } from 'react';
import { CameraPanel, Tabs, ZoomPicture, type CameraPanelProps } from '../../../components';

const VIEWS = [
  { id: 'picture', label: 'Picture', icon: 'image' as const },
  { id: 'camera', label: 'Camera', icon: 'camera' as const },
];

const none = () => {};

interface Props {
  src?: string;
  alt: string;
  empty: string;
  busy?: ReactNode;
  stage?: ReactNode;
  camera?: CameraPanelProps;
}

export function EditorStage({ src, alt, empty, busy, stage, camera }: Props) {
  const [view, setView] = useState('picture');
  const [lens, setLens] = useState(35);
  const picture = <ZoomPicture className="tw:h-[46vh]" src={src} alt={alt} empty={empty} busy={busy} />;
  if (!stage) return picture;
  return (
    <div>
      <Tabs label="View" look="plain" tabs={VIEWS} value={view} onChange={setView} />
      {view === 'picture' ? (
        picture
      ) : (
        <div className="tw:relative tw:h-[46vh] tw:overflow-hidden" data-stage="">
          {stage}
          <CameraPanel {...(camera ?? { lens, onLens: setLens, looking: false, onBack: none, onPut: none, onReset: none })} />
          {busy}
        </div>
      )}
    </div>
  );
}
