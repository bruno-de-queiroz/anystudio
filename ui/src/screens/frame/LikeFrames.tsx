/* Other frames as a reference for the picture of this one. */
import { memo, useState } from 'react';
import { AssetPicker, ReferenceList } from '../../components';
import { shallow, useFileSrc, useFilm, useSelectionActions } from '../../state';
import { useEditFrame, useF, type FrameData } from './data';

const none: number[] = [];
const key = (n: number | string) => `frame:${n}`;

export const LikeFrames = memo(function LikeFrames({ id }: { id: number }) {
  const src = useFileSrc();
  const like = useF(id, (f) => f.like, shallow) ?? none;
  const how = useF(id, (f) => f.how, shallow);
  // "number id picture" per frame: a text, so that typing elsewhere draws nothing
  const frames = useFilm(
    (s) => (s.project.frames as FrameData[]).map((f, k) => `${k + 1}\n${f.id}\n${f.img ?? ''}`),
    shallow,
  ).map((t) => {
    const [n, other, img] = t.split('\n') as [string, string, string];
    return { id: key(other), frame: Number(other), name: `Frame ${n}`, image: img ? src(img) : undefined };
  });
  const [adding, setAdding] = useState(false);
  const edit = useEditFrame(id);
  const { openFrame } = useSelectionActions();
  const stale = (f: FrameData) => (f.img ? { old: true } : {});

  const items = like.flatMap((n) => frames.filter((f) => f.frame === n)).map((f) => ({ ...f, how: how?.[f.id] ?? '' }));
  const left = frames.filter((f) => f.frame !== id && f.image && !like.includes(f.frame));
  const number = (k: string) => Number(k.slice(6));
  return (
    <ReferenceList
      data-like=""
      title="Frames"
      items={items}
      adding={adding}
      onToggleAdd={() => setAdding((a) => !a)}
      picker={
        <AssetPicker
          assets={left}
          onPick={(k) => {
            setAdding(false);
            edit((f) => ({ like: [...(f.like ?? []), number(k)], ...stale(f) }));
          }}
        >
          {!left.length && <small className="tw:text-xs tw:text-dim">No other frame has a picture yet.</small>}
        </AssetPicker>
      }
      onOpen={(k) => openFrame(number(k))}
      onRemove={(k) =>
        edit((f) => {
          const rest = (f.like ?? []).filter((x) => x !== number(k));
          const { [k]: _, ...notes } = f.how ?? {};
          return { like: rest.length ? rest : undefined, how: Object.keys(notes).length ? notes : undefined, ...stale(f) };
        })
      }
      onHow={(k, text) =>
        edit((f) => {
          const { [k]: _, ...notes } = f.how ?? {};
          const next = text ? { ...notes, [k]: text } : notes;
          return { how: Object.keys(next).length ? next : undefined };
        }, `how:${k}`)
      }
    />
  );
});
