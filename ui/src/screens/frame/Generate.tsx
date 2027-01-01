import { useQuery } from '@tanstack/react-query';
import { memo, useMemo } from 'react';
import { lorasQuery, modelsQuery } from '../../api/queries';
import { GeneratePanel, type GenerateValues } from '../../components';
import { frameModel, type ModelInfo } from '../../lib/prompts/picture';
import { pictureSettings } from '../../lib/prompts/settings';
import { useMake } from '../../make';
import { formatSize, loraPanel } from '../../model';
import { useFilm, useFilmActions, useFilmStore, useFrameJob, useOverlayActions, useResolved } from '../../state';
import { useF } from './data';
import { usePainters } from './usePainters';

export const Generate = memo(function Generate({ id }: { id: number }) {
  const make = useMake();
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const models = useQuery(modelsQuery()).data;
  const loras = useQuery(lorasQuery()).data;
  const busy = !!useFrameJob(id, 'picture');
  const madeIn = useF(id, (f) => (f.img ? f.pf?.[f.img] : undefined));
  const format = useFilm((s) => (s.project.film as { format?: string }).format ?? '16:9');
  const { only, over } = usePainters(id, models);

  const usual = useFilm((s) => frameModel(s.project, id, models as ModelInfo[] | undefined));
  const list = useMemo(() => (models ?? []).map((m) => ({ id: m.id, name: m.name, poses: m.posed })), [models]);
  const lora = useMemo(() => loraPanel(loras), [loras]);
  const values = useMemo(() => ({ ...pictureSettings(store.get().project, id, undefined, lora.usual), model: usual }), [store, id, usual, lora]);
  const size = useMemo(() => formatSize(format), [format]);

  const keep = (v: GenerateValues) =>
    // no step of its own to undo, so that the panel and the film never differ
    film.result((p) => ({
      ...p,
      film: { ...p.film, pm: p.film.pm || v.model !== usual ? v.model : undefined, fmp: v.mp, seed: v.seed, random: v.random || undefined, noFaces: v.faces ? undefined : true, control: v.control, loras: v.loras },
    }));

  const unseen = useResolved({ level: 'frame', id }).filter((r) => r.asset.t === 'Character' && !r.views[0]?.i);
  const hint = unseen.length
    ? `${unseen.map((r) => (r.asset.states.length > 1 ? `${r.asset.n} (${r.state.n})` : r.asset.n)).join(', ')} ${unseen.length > 1 ? 'have' : 'has'} no picture yet, so the image model does not get ${unseen.length > 1 ? 'them' : 'it'}`
    : madeIn && madeIn !== format
      ? `This picture was made in ${madeIn}, so it is cropped here`
      : undefined;

  return (
    <GeneratePanel
      key={`${!!loras} ${usual}`}
      type="Frame"
      models={list}
      size={size}
      values={values}
      onChange={keep}
      onGenerate={(v) => make.picture(id, v).catch(fail)}
      disabled={busy}
      hint={hint}
      only={only}
      paintsOver={over}
      loraInfo={lora.info}
      loraChoices={lora.choices}
      seedTip="The same number paints the same picture again. Change it for another version of this film's frames."
    />
  );
});
