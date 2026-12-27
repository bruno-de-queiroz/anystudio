import { Button, LOOK_AROUND, PoseControls, StandingFields, StrengthField, TextField } from '../../components';
import { tallOf } from '../../lib/poses';
import { LOOK_START, LOOK_STRENGTH } from '../../model/knobs';
import { useFrameProps } from '../../stage/useFrameScene';
import { useAsset, useFilmActions, useResolved } from '../../state';
import { useEditFrame, useF, type Standing } from './data';
import type { StageCommands } from './stage-slot';

export function FigureControls({ id, busy, commands }: { id: number; busy: boolean; commands: StageCommands | null }) {
  const sel = useF(id, (f) => f.stage?.sel) ?? '';
  const pins = useFrameProps(id);
  const own = useF(id, (f) => f.stage?.who[sel]);
  const pin = pins.who[sel];
  const person = pin ? { ...pin, t: pin.t ?? 0 } : own;
  const asset = useAsset(sel);
  const resolved = [...pins.all, ...useResolved({ level: 'frame', id })].find((r) => r.asset.id === sel);
  const mood = useF(id, (f) => f.moods?.[sel]) ?? '';
  const strong = useF(id, (f) => f.strong?.[sel]) ?? LOOK_START;
  const real = useF(id, (f) => !!f.stage?.n);
  const edit = useEditFrame(id);
  const film = useFilmActions();

  const stand = (fields: Partial<Standing> | null) =>
    edit((f) => {
      const who = { ...f.stage!.who };
      if (fields) who[sel] = { ...person!, ...fields };
      else delete who[sel];
      const stage = fields ? { ...f.stage!, who } : { ...f.stage!, who, sel: '', out: { ...f.stage!.out, [sel]: 1 } };
      return { stage, ...(f.img && { old: true }) };
    });
  const character = asset?.t === 'Character';
  const tall = person?.h ?? (resolved ? tallOf({ tall: resolved.tall, t: resolved.asset.t, look: resolved.look, wear: resolved.wear }) : 1.7);

  if (!person || !asset)
    return (
      <small className="tw:text-xs tw:text-dim">Click a person to pose them. {LOOK_AROUND}</small>
    );
  return (
    <PoseControls
      key={sel}
      figure={person}
      label={`Pose of ${asset.n}`}
      busy={busy}
      waiting={!commands}
      onPose={character ? (words, again) => commands?.pose(sel, words, again) : undefined}
      onTurn={(degrees) => stand({ t: (person.t + degrees + 360) % 360, hand: 1 })}
      note={
        character && (
          <>
            <TextField
              label="Facial expression"
              maxLength={120}
              placeholder="For example: a small, worried smile"
              disabled={busy}
              value={mood}
              onChange={(v) => edit((f) => ({ moods: { ...f.moods, [sel]: v }, ...(f.img && { old: true }) }), `mood:${sel}`)}
              onBlur={film.endStep}
              data-mood=""
            />
            {mood.trim() && real && (
              <StrengthField
                label="Strength"
                range={LOOK_STRENGTH}
                value={strong}
                onChange={(v) => edit((f) => ({ strong: { ...f.strong, [sel]: v }, ...(f.img && { old: true }) }), `strong:${sel}`)}
                reason={busy ? 'Wait until the pose is ready' : undefined}
                data-strong=""
              />
            )}
          </>
        )
      }
    >
      <StandingFields
        tall={tall}
        above={person.y ?? 0}
        tip={`Saved with ${asset.n}, for every frame`}
        busy={busy}
        onTall={(h) => {
          film.editAsset(sel, { tall: h }, { merge: `tall:${sel}` });
          stand({ h });
        }}
        onAbove={(y) => stand({ y })}
        onOut={() => stand(null)}
      >
        <Button disabled={busy || !commands} onClick={() => commands?.lookAt(sel)} data-a="stageAim">
          Look here
        </Button>
      </StandingFields>
    </PoseControls>
  );
}
