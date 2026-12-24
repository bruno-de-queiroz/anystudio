import { memo, useEffect, useRef } from 'react';
import { lensOf, limbs, type Camera, type Joints } from '../../lib/poses';
import { drawRoom, type PlainGeo } from '../../lib/stage';
import { limbColour } from '../../lib/stage/colours';
import { drawBody, type Capsule } from '../../lib/stage/figures';
import { formatSize } from '../../model';
import { useFileSrc, useFilm } from '../../state';
import { Marks } from '../frame/Marks';
import type { FrameData } from '../frame/data';
import { roomOf, type RoomFigure } from './room';

const WIDTH = 640;

const Room = memo(function Room({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const room = useFilm((s) => roomOf(s.project, id));
  const format = useFilm((s) => s.project.film.format);
  const [w, h] = formatSize(format);
  const height = Math.round((WIDTH * h) / w);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const { cam, set, geo, figures } = JSON.parse(room) as { cam: Camera; set: boolean; geo: PlainGeo | null; figures: RoomFigure[] };
    drawRoom(canvas, cam, set, geo);
    const body = figures.flatMap(({ j, k = 1 }, n): Capsule[] => limbs(j as Joints).map((l) => [l.from, l.to, l.radius * k, limbColour(n, l.shade)]));
    drawBody(g, lensOf({ ...cam, ty: cam.ty ?? 0.95 }, canvas.width, canvas.height), body, canvas.width, canvas.height);
  }, [room, height]);

  return <canvas ref={ref} width={WIDTH} height={height} className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" />;
});

export const FramePicture = memo(function FramePicture({ id }: { id: number }) {
  const src = useFileSrc();
  const img = useFilm((s) => (s.project.frames.find((f) => f.id === id) as FrameData | undefined)?.img);
  const drawings = useFilm((s) => (s.project.frames.find((f) => f.id === id) as FrameData | undefined)?.dws);
  const format = useFilm((s) => s.project.film.format);
  if (!img) return <Room id={id} />;
  const marks = drawings?.filter((d) => d.img === img).flatMap((d) => d.marks) ?? [];
  const [w, h] = formatSize(format);
  return (
    <>
      <img className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" src={src(img)} alt="" draggable={false} />
      {marks.length > 0 && <Marks marks={marks} aspect={w / h} />}
    </>
  );
});
