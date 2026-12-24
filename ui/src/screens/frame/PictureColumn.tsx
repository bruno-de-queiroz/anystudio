import { memo, useState, type ReactNode } from 'react';
import { Tabs } from '../../components';
import { CameraView } from './CameraView';
import { Generate } from './Generate';
import { PictureTab, type PictureMode } from './PictureTab';
import { PromptForm } from './PromptForm';

export type FrameTab = 'pic' | 'cam';

interface Props {
  id: number;
  tab: FrameTab;
  onTab: (tab: FrameTab) => void;
  stage?: ReactNode;
}

export const PictureColumn = memo(function PictureColumn({ id, tab, onTab, stage }: Props) {
  const [mode, setMode] = useState<PictureMode>('gen');
  return (
    <>
      <Tabs
        label="Frame view"
        value={tab}
        onChange={(t) => onTab(t as FrameTab)}
        tabs={[
          { id: 'pic', label: 'Picture', icon: 'image', props: { 'data-t': 'pic' } },
          { id: 'cam', label: 'Camera', icon: 'camera', props: { 'data-t': 'cam' } },
        ]}
      />
      <div className="tw:flex-none tw:pb-10">
        {tab === 'cam' ? (
          <CameraView id={id} stage={stage}>
            <div className="tw:min-w-0">
              <PromptForm id={id} />
            </div>
          </CameraView>
        ) : (
          <PictureTab id={id} mode={mode} onMode={setMode} />
        )}
      </div>
      {(tab === 'cam' || mode === 'gen') && <Generate id={id} />}
    </>
  );
});
