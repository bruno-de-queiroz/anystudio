/* The one panel that has the frame's picture made. Its settings count for the whole film and are kept in it. */
import { useQuery } from '@tanstack/react-query';
import { memo, useMemo } from 'react';
import { lorasQuery, modelsQuery } from '../../api/queries';
import { CheckField, GeneratePanel, type GenerateValues } from '../../components';
import { useMake } from '../../make';
import { formatSize, type Project } from '../../model';
import { isOutdated, useFilm, useFilmActions, useFilmStore, useFrameJob, useOverlayActions } from '../../state';
import { frameOf, useEditFrame, useF } from './data';

const SEED = 21;

function settings(p: Project, loras: GenerateValues['loras']): GenerateValues {
  const film = p.film as { pm?: string; fmp?: number; seed?: number; noFaces?: boolean; control?: number; loras?: GenerateValues['loras'] };
  return {
    model: film.pm ?? 'qwen',
    mp: Number(film.fmp) || 2,
    seed: film.seed ?? SEED,
    layout: 'single',
    lifelike: false,
    faces: !film.noFaces,
    control: film.control ?? 1,
    loras: { ...loras, ...film.loras },
  };
}

export const Generate = memo(function Generate({ id }: { id: number }) {
  const make = useMake();
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const models = useQuery(modelsQuery()).data;
  const loras = useQuery(lorasQuery()).data;
  const busy = !!useFrameJob(id);
  const has = useF(id, (f) => !!(f.ask ?? '').trim());
  const img = useF(id, (f) => !!f.img);
  const madeIn = useF(id, (f) => (f.img ? f.pf?.[f.img] : undefined));
  const format = useFilm((s) => (s.project.film as { format?: string }).format ?? '16:9');
  const old = useFilm((s) => {
    const f = frameOf(s.project, id);
    return !!f && isOutdated(s.project, f);
  });
  const posed = useF(id, (f) => Object.keys(f.stage?.who ?? {}).length > 0);
  // blocks that can stay as they are: of an extracted picture, or moved by hand
  const blocks = useF(id, (f) => !!(f.geo || f.stage?.mine));
  const free = useF(id, (f) => !!f.free);
  const edit = useEditFrame(id);

  const list = useMemo(() => (models ?? []).map((m) => ({ id: m.id, name: m.name, poses: m.posed })), [models]);
  const usual = useMemo(
    () => Object.fromEntries(Object.entries(loras?.models ?? {}).map(([m, l]) => [m, l.map((x) => ({ name: x.name, on: x.there, strength: x.strength }))])),
    [loras],
  );
  const info = useMemo(() => {
    const here = new Set(loras?.files);
    return Object.fromEntries(
      Object.values(loras?.models ?? {}).flat().map((l) => [l.name, { role: l.role === 'speed' ? ('speed' as const) : undefined, gone: !here.has(l.name) }]),
    );
  }, [loras]);
  const values = useMemo(() => settings(store.get().project, usual), [store, usual]);
  const size = useMemo(() => formatSize(format), [format]);

  const keep = (v: GenerateValues) =>
    // no step of its own to undo, so that the panel and the film never differ
    film.result((p) => ({
      ...p,
      film: { ...p.film, pm: v.model, fmp: v.mp, seed: v.seed, noFaces: v.faces ? undefined : true, control: v.control, loras: v.loras },
    }));

  const hint = !has
    ? 'Describe the picture first'
    : madeIn && madeIn !== format
      ? `This picture was made in ${madeIn}, so it is cropped here`
      : old
        ? 'You changed something after this picture was made'
        : img
          ? 'The current picture is kept as a version'
          : undefined;

  return (
    <GeneratePanel
      // what comes later from the server starts the panel again
      key={`${!!loras}`}
      type="Frame"
      models={list}
      size={size}
      values={values}
      onChange={keep}
      onGenerate={(v) => make.picture(id, v).catch(fail)}
      label={img ? 'Generate new picture' : 'Generate picture'}
      disabled={!has || busy}
      hint={hint}
      figures={posed}
      loraInfo={info}
      loraChoices={loras?.files}
      seedTip="The same number paints the same picture again. Change it for another version of this film's frames."
      extra={
        blocks && (
          <CheckField look="button" label="Keep camera and blocks" checked={!free} onChange={(on) => edit(() => ({ free: on ? undefined : true }))} data-keepb="" />
        )
      }
    />
  );
});
