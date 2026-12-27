import { useForm } from '@tanstack/react-form';
import { useRef, useState } from 'react';
import { Button, GeneratePanel, IconButton, type GenerateValues } from '../../../components';
import { tallOf } from '../../../lib/poses';
import { studioHome } from '../../../lib/stage';
import { ASSET_FORMAT, diskCategory, diskFolder, formatSize, MADE, MAX_REFERENCES, slug, viewName, type AssetType, type Layout, type MadeType, type View } from '../../../model';
import { useFilm, useFilmActions, useFilmStore } from '../../../state';
import { useFiles } from '../../library/files';
import { sizeOf } from '../sizes';
import { message } from '../changes';
import { Making } from '../Making';
import { usePanorama } from '../usePanorama';
import { useLoras, useModels } from '../useModels';
import { Versions } from '../Versions';
import { type Input, save } from './actions';
import { AssetEditor, type AssetEditorProps } from './AssetEditor';
import { find, layoutOf, startFields, startKnobs, startPics, startPose, type Pic, type Target } from './draft';
import { EditorStage } from './EditorStage';
import { RefPicker } from './RefPicker';
import { References } from './References';
import { STUDIO_RATIO } from './stage-size';
import { Studio, type Pose } from './Studio';
import { ViewFields } from './ViewFields';

interface Props extends Omit<AssetEditorProps, 'type'> {
  type: AssetType;
  target: Target;
  fresh: boolean; // it began as a new asset: its name and description stay in the form
  busy: boolean;
  error: string;
  onError: (error: string) => void;
  onGenerate: (input: Input, knobs: GenerateValues) => void;
}

export function EditorForm({ type, target, fresh, busy, error, onError, onGenerate, folder, onBack }: Props) {
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();
  const models = useModels();
  const lora = useLoras();
  const panorama = usePanorama(target.asset, target.state);
  const made = type as MadeType;
  const texts = MADE[made];
  const asset = useFilm((s) => s.project.assets.find((a) => a.id === target.asset));
  const [start] = useState(() => {
    const p = store.get().project;
    return { fields: startFields(p, target, fresh), pics: startPics(p, target), knobs: startKnobs(p, target, type, models), pose: startPose(p, target) };
  });
  const { state, view, index, main } = find(store.get().project, target);
  const [pics, setPics] = useState<Pic[]>(start.pics);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState<MadeType>();
  const [knobs, setKnobs] = useState({ values: start.knobs, key: 0 });
  const current = useRef(start.knobs);
  const [layout, setLayout] = useState(start.knobs.layout);
  const [pose, setPose] = useState(start.pose);
  const inStudio = useRef(false);
  const looking = useRef<Pose | undefined>(undefined); // what the camera view of a scenario shows is what is made
  const form = useForm({ defaultValues: start.fields });

  const seen = (): Pose | undefined => (looking.current ? { ...looking.current, ...(pose?.props && { props: pose.props }) } : pose);
  const input = (): Input => ({ film, project: () => store.get().project, type, target, fresh, folder, fields: form.state.values, pics, camera: seen() ?? (inStudio.current ? {} : undefined) });
  const relayout = (next: Layout) => {
    if (next === layout) return;
    setLayout(next);
    if (next !== 'single' && pose?.who)
      setPose({ ...pose, cam: studioHome({ height: pose.who.h ?? 1.7, view: main ? undefined : form.state.values.label, faces: next === 'grid' }) });
  };
  const setKind = (index: number, kind: NonNullable<Pic['as']>) =>
    setPics(
      pics.map(({ as, ...p }, k) => {
        const next = k === index ? kind : as;
        return next ? { ...p, as: next } : p;
      }),
    );
  const referred = (i: string): Pic => {
    const prop = type !== 'Prop' && store.get().project.assets.find((a) => a.t === 'Prop' && a.states[0]!.views[0]?.i === i);
    return prop ? { i, as: 'prop', use: `the ${prop.n}${type === 'Character' ? ', which the person wears or carries' : ''}` } : { i, use: '' };
  };
  const add = (files: string[]) => {
    setPics((now) => [...now, ...files.filter((i) => !now.some((p) => p.i === i)).map(referred)].slice(0, MAX_REFERENCES));
    if (pics.length + files.length > MAX_REFERENCES) onError(`Up to ${MAX_REFERENCES} pictures. Take one out first.`);
  };
  const upload = async (list: File[]) => {
    const into = asset ? diskFolder(asset) : `${diskCategory(type)}/${slug(form.state.values.n)}`;
    try {
      const done: string[] = [];
      for (const file of list.slice(0, MAX_REFERENCES)) done.push(await files.upload(into, file));
      add(done);
    } catch (e) {
      onError(message(e));
    }
  };
  const chip = (name: string, words: string, multi: View['multi']) => {
    form.setFieldValue('label', name);
    form.setFieldValue('say', words);
    const values = { ...current.current, layout: layoutOf(multi) };
    current.current = values;
    relayout(values.layout);
    setKnobs((k) => ({ values, key: k.key + 1 }));
  };

  const name = view ? viewName({ t: type }, state!, index) : '';
  const title = !asset ? `New ${texts.noun}` : view ? `Edit ${main ? name : 'view'} of ${asset!.n}` : main ? `${asset!.n}: ${state!.n}` : `New view of ${asset!.n}`;
  const single = !main;
  const says = single ? 'Making the view' : texts.busy;

  const sub = adding && (
    <AssetEditor
      type={adding}
      onBack={(id) => {
        setAdding(undefined);
        const i = store.get().project.assets.find((a) => a.id === id)?.states[0]!.views[0]?.i;
        if (i) add([i]);
      }}
    />
  );

  return (
    <>
      {sub}
      <div className={sub ? 'tw:hidden' : 'tw:flex tw:min-h-0 tw:flex-1 tw:flex-col'} data-place="editor">
        <div className="tw:flex tw:min-h-36 tw:items-center tw:gap-10 tw:px-20 tw:pt-16">
          <IconButton icon="back" label="Back" onClick={() => onBack(target.asset)} data-a="backC" />
          <h2 className="tw:m-0 tw:text-lg">{title}</h2>
          <p className="tw:m-0 tw:flex-1 tw:text-bad" role="alert">
            {error}
          </p>
          <Button
            variant="go"
            disabled={busy}
            onClick={() => {
              const same = JSON.stringify([form.state.values, pics]) === JSON.stringify([start.fields, start.pics]);
              const done = view && same && !pose?.props ? { asset: target.asset } : save(input());
              if (typeof done === 'string') return onError(done);
              if (single) panorama?.keep();
              onBack(done.asset);
            }}
            data-a="saveC"
          >
            Save {single ? 'view' : texts.noun}
          </Button>
        </div>
        <div className="tw:min-h-0 tw:flex-1 tw:overflow-auto tw:px-20 tw:py-12">
          <form.Subscribe selector={(s) => s.values}>
            {(v) => (
              <EditorStage
                src={files.src(view?.i ?? pics[0]?.i)}
                alt={view ? `${asset!.n}, ${name}` : 'The main reference'}
                empty={`Choose pictures, or describe the ${texts.noun} and make ${made === 'Background' ? 'it' : 'the sheet'}`}
                busy={busy && <Making says={says} asset={target.asset} />}
                ratio={made === 'Background' ? undefined : STUDIO_RATIO}
                first={made === 'Background' && !main && !view ? 'camera' : 'picture'}
                onCamera={(open) => {
                  inStudio.current = open && made === 'Character';
                  setPose(seen());
                  looking.current = undefined;
                }}
                camera={
                  made === 'Character' || (made === 'Background' && state?.views[0]) ? (
                    <Studio
                      asset={target.asset}
                      state={state?.id}
                      character={made === 'Character'}
                      layout={layout}
                      height={tallOf({ tall: sizeOf(type, v.size).tall ?? asset?.tall, t: type, look: v.look || asset?.look, wear: v.wear || state?.wear })}
                      view={main ? '' : v.label}
                      pose={pose}
                      onPose={setPose}
                      onLook={(look) => (looking.current = look)}
                      shown={main ? undefined : view}
                      busy={busy}
                      fixed={main}
                    />
                  ) : undefined
                }
              />
            )}
          </form.Subscribe>
          <div className="tw:mt-16 tw:grid tw:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] tw:gap-28">
            <form.Subscribe selector={(s) => s.values}>
              {(v) => <ViewFields type={made} value={v} onChange={(k, x) => form.setFieldValue(k, x as never)} isNew={fresh} main={main} onChip={chip} disabled={busy} />}
            </form.Subscribe>
            <div>
              <References pics={pics} onChange={setPics} onAdd={() => setPicking((p) => !p)} adding={picking} placeholder={texts.use} disabled={busy} onKind={made === 'Background' && main ? setKind : undefined} />
              {picking && (
                <RefPicker
                  chosen={pics.map((p) => p.i)}
                  onToggle={(i) => (pics.some((p) => p.i === i) ? setPics(pics.filter((p) => p.i !== i)) : add([i]))}
                  onFiles={(list) => void upload(list)}
                  onNew={(t) => {
                    setPicking(false);
                    setAdding(t);
                  }}
                  onClose={() => setPicking(false)}
                />
              )}
            </div>
            {view && (
              <div>
                <Versions asset={target.asset!} state={state!.id} view={index} />
              </div>
            )}
          </div>
        </div>
        <div className="tw:px-16 tw:pb-14">
          <GeneratePanel
            key={`${knobs.key}:${models.length}:${!!lora.choices}`}
            type={made}
            models={models}
            size={formatSize(ASSET_FORMAT)}
            values={{ ...knobs.values, loras: { ...lora.usual, ...knobs.values.loras } }}
            loraInfo={lora.info}
            loraChoices={lora.choices}
            onChange={(values) => {
              if (values.random !== current.current.random) film.result((p) => ({ ...p, film: { ...p.film, random: values.random || undefined } }));
              current.current = values;
              relayout(values.layout);
            }}
            onGenerate={(values) => {
              setPose(seen());
              onGenerate(input(), values);
            }}
            disabled={busy}
            hint={single ? undefined : made === 'Background' && Object.keys(state?.props ?? {}).length ? 'Its props stand where this picture shows them. Move them in another view.' : texts.hint}
          />
        </div>
      </div>
    </>
  );
}
