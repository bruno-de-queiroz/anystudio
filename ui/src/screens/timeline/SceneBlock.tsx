import { Fragment, memo, useCallback, type DragEvent } from 'react';
import { Button, cx } from '../../components';
import { sumSeconds } from '../../lib/flow';
import { useGo } from '../../routes';
import type { Frame, RoleId } from '../../model';
import { shallow, useFilm, useFilmActions, useFilmStore, useSelection } from '../../state';
import { BLOCK } from './FilmBlock';
import { endOfScene, framesIn, landing, sceneSeconds } from './flow';
import { FrameCard } from './FrameCard';
import { Gap } from './Gap';
import { carry, carrying } from './shared';
import { Tags } from './Tags';
import { brief, type Noted } from './text';

const NEW_CAM = { yaw: 30, pitch: 12, dist: 5.2, lens: 35 };

export const SceneBlock = memo(function SceneBlock({ id, role }: { id: number; role: RoleId }) {
  const number = useFilm((s) => s.project.scenes.findIndex((x) => x.id === id) + 1);
  const head = useFilm((s) => String((s.project.scenes.find((x) => x.id === id) as Noted | undefined)?.d?.director?.head || 'Untitled scene'));
  const text = useFilm((s) => brief(s.project.scenes.find((x) => x.id === id) as Noted | undefined, 'scene', role));
  const ids = useFilm((s) => framesIn(s.project, id), shallow);
  const seconds = useFilm((s) => Math.round(sumSeconds(sceneSeconds(s.project, id).map((dur) => ({ dur }))) * 10) / 10);
  const picked = useSelection((s) => s.scene === id);
  const film = useFilmActions();
  const store = useFilmStore();
  const go = useGo();

  const insert = useCallback(
    (at: number) => {
      const p = store.get().project;
      const before = p.frames[at - 1];
      const people = before?.sc === id ? before.links.filter((l) => p.assets.some((a) => a.id === l.a && a.t === 'Character')) : [];
      const from = { id: 0, sc: id, links: people, cam: { ...NEW_CAM }, ask: '', dur: 3 } as unknown as Frame;
      go.frame(film.addFrame(id, at, from));
    },
    [film, store, go, id],
  );
  const insertAfter = useCallback((frame: number) => insert(store.get().project.frames.findIndex((f) => f.id === frame) + 1), [insert, store]);

  const drop = (e: DragEvent) => {
    const c = carrying();
    if (!c) return;
    e.preventDefault();
    const p = store.get().project;
    if (c.kind === 'scene') {
      const from = p.scenes.findIndex((x) => x.id === c.id);
      film.moveScene(c.id, landing(from, p.scenes.findIndex((x) => x.id === id)));
    } else {
      const from = p.frames.findIndex((f) => f.id === c.id);
      film.moveFrame(c.id, landing(from, endOfScene(p, id)), id);
    }
  };

  return (
    <section
      data-scene={id}
      aria-label={`Scene ${number}`}
      onDragOver={(e) => carrying() && e.preventDefault()}
      onDrop={drop}
      className="tw:-mx-14 tw:px-14 tw:pt-16 tw:pb-14 tw:odd:bg-[#1c1c1e]"
    >
      <div className="tw:mb-4">
        <Button
          variant="bare"
          draggable
          data-pk="scene"
          data-id={id}
          aria-current={picked || undefined}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            carry({ kind: 'scene', id });
          }}
          onDragEnd={() => carry(null)}
          onClick={() => go.scene(id)}
          className={cx(BLOCK, 'tw:py-0! tw:pb-8! tw:text-ink!')}
        >
          <span className="tw:mb-4 tw:flex tw:justify-between tw:gap-12 tw:text-xs tw:text-dim">
            <span className={cx('tw:font-semibold', picked && 'tw:text-acc')}>Scene {number}</span>
            <span>{`${ids.length} ${ids.length === 1 ? 'frame' : 'frames'}, ${seconds} s`}</span>
          </span>
          <b className="tw:font-mono tw:text-base tw:tracking-[-.01em]">{head}</b>
          <br />
          <span className="tw:text-dim">{text}</span>
        </Button>
        <Tags level="scene" id={id} role={role} />
      </div>
      <div className="tw:flex tw:overflow-x-auto tw:px-2 tw:pt-8 tw:pb-12" data-strip="">
        {ids.map((f) => (
          <Fragment key={f}>
            <FrameCard id={f} role={role} />
            <Gap id={f} onInsert={insertAfter} />
          </Fragment>
        ))}
        <Button
          className="tw:mt-26 tw:h-(--ch,126px) tw:w-(--cw,224px) tw:flex-none tw:border-dashed! tw:text-dim!"
          onClick={() => insert(endOfScene(store.get().project, id))}
          data-a="add"
          data-sc={id}
        >
          Add frame
        </Button>
      </div>
    </section>
  );
});
