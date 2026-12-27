import { useState } from 'react';
import { Button, Dialog, IconButton, JobProgress, ZoomImage } from '../../components';
import { cameraOf } from '../../lib/prompts/asset-form';
import { homeCam, onPanorama, type Camera, type ScenePlace } from '../../lib/stage';
import { viewName, type Id } from '../../model';
import { saysJob, useAsset, useFileSrc } from '../../state';
import { usePanorama } from './usePanorama';

interface Props {
  asset: Id;
  state: Id;
  place: ScenePlace;
  camera: Camera;
}

const spot = (place: ScenePlace, cam: Camera) => {
  const [left, top] = onPanorama(place, cam).map((v) => `${Math.max(5, Math.min(95, v * 100)).toFixed(1)}%`);
  return { left, top };
};

/* where every view of the place looks, and the camera now */
function Marks({ asset, state, place, camera }: Props) {
  const found = useAsset(asset)!;
  const own = found.states.find((s) => s.id === state)!;
  const at = 'tw:absolute tw:-translate-1/2 tw:rounded-full tw:border tw:border-white';
  return (
    <span className="tw:pointer-events-none tw:absolute tw:inset-0" data-marks="">
      <span className={`${at} tw:size-22 tw:border-2 tw:border-acc!`} style={spot(place, camera)} />
      {own.views.map((v, n) => {
        const from = cameraOf(v) as { cam?: Camera; i?: string } | undefined;
        const cam = n ? from?.i === place.id && from.cam : place.cam;
        return cam && (!n || !homeCam(cam, place.cam)) ? (
          <span key={v.id} className={`${at} tw:grid tw:size-16 tw:place-items-center tw:bg-shade tw:text-xs tw:text-white`} style={spot(place, cam)} title={viewName(found, own, n)} data-mark={v.id}>
            {n + 1}
          </span>
        ) : null;
      })}
    </span>
  );
}

/** The panorama that the camera view of a closed room is standing in, in the corner of that view. */
export function PanoramaThumb(props: Props) {
  const { asset, state, place } = props;
  const room = usePanorama(asset, state);
  const src = useFileSrc();
  const [open, setOpen] = useState(false);
  if (!room?.closed) return null;
  const { file, job, paint } = room;
  const again = (
    <Button variant="over" small className="tw:justify-center tw:leading-normal!" disabled={!!job} title={job ? saysJob(job) : file ? 'Paint the whole room again' : 'Paint the whole room, all around'} onClick={paint} data-a="paintRoom">
      {job ? 'Painting…' : file ? 'Paint again' : 'Paint panorama'}
    </Button>
  );
  return (
    <div className="tw:absolute tw:right-8 tw:bottom-8 tw:z-1 tw:grid tw:w-[26%] tw:gap-6" data-panorama="">
      {(file || job) && (
        <div className="tw:relative tw:min-h-60 tw:overflow-hidden tw:rounded-md tw:border tw:border-edge tw:bg-picture">
          {!file && <img className="tw:block tw:w-full" src={src(place.id)} alt="" />}
          {file && (
            <Button variant="bare" title="See the whole panorama" className="tw:block tw:w-full tw:p-0!" onClick={() => setOpen(true)} data-a="seePanorama">
              <img className="tw:block tw:w-full" src={src(file)} alt="The whole room as a panorama" />
              <Marks {...props} />
            </Button>
          )}
          {job && <JobProgress uid={job.uid} says={saysJob(job)} small />}
        </div>
      )}
      {again}
      {open && (
        <Dialog open onClose={() => setOpen(false)} label="Panorama" size="view">
          <div className="tw:mb-10 tw:flex tw:justify-end">
            <IconButton icon="x" label="Close" onClick={() => setOpen(false)} />
          </div>
          <ZoomImage src={src(file)} alt="The whole room as a panorama" />
        </Dialog>
      )}
    </div>
  );
}
