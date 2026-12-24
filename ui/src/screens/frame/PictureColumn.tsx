import { memo, useState, type ReactNode } from 'react';
import { Tabs } from '../../components';
import { isOutdated, useFilm } from '../../state';
import { CameraView } from './CameraView';
import { frameOf } from './data';
import { Generate } from './Generate';
import { PictureTab, type PictureMode } from './PictureTab';
import { PromptForm } from './PromptForm';

export type FrameTab = 'pic' | 'cam';

const Status = ({ id }: { id: number }) => {
  const old = useFilm((s) => {
    const f = frameOf(s.project, id);
    return !!f && isOutdated(s.project, f);
  });
  return old ? <span className="tw:ml-auto tw:self-center tw:text-xs tw:text-old" data-outdated="">Picture out of date</span> : null;
};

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
      >
        <Status id={id} />
      </Tabs>
      <div className="tw:flex-none tw:pb-10">
        {tab === 'cam' ? (
          <>
            <CameraView id={id} stage={stage} />
            <div className="tw:mt-12">
              <PromptForm id={id} />
            </div>
          </>
        ) : (
          <PictureTab id={id} mode={mode} onMode={setMode} />
        )}
      </div>
      {(tab === 'cam' || mode === 'gen') && <Generate id={id} />}
    </>
  );
});
