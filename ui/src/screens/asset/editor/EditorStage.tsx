import { useState, type ReactNode } from 'react';
import { StageSize, Tabs, ZoomImage } from '../../../components';
import { EDITOR_STAGE } from './stage-size';

const stageTabs = (scenario: boolean) => [
  { id: 'picture', label: 'Picture', icon: 'image' as const },
  { id: 'camera', label: scenario ? 'Panorama' : 'Camera', icon: 'camera' as const },
];

interface Props {
  src?: string;
  alt: string;
  empty: string;
  busy?: ReactNode;
  camera?: ReactNode;
  ratio?: number;
  scenario?: boolean;
  first?: 'picture' | 'camera';
  onCamera: (open: boolean) => void;
}

export function EditorStage({ src, alt, empty, busy, camera, ratio, scenario = false, first = 'picture', onCamera }: Props) {
  const [view, setView] = useState<string>(first);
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
          tabs={stageTabs(scenario)}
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
