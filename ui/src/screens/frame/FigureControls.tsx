import { Button, LOOK_AROUND, NumberField, PoseControls, StrengthField, TextField } from '../../components';
import { tallOf } from '../../lib/poses';
import { LOOK_START, LOOK_STRENGTH } from '../../model/knobs';
import { useAsset, useFilmActions, useResolved } from '../../state';
import { useEditFrame, useF, type Standing } from './data';
import type { StageCommands } from './stage-slot';

export function FigureControls({ id, busy, commands }: { id: number; busy: boolean; commands: StageCommands | null }) {
  const sel = useF(id, (f) => f.stage?.sel) ?? '';
  const person = useF(id, (f) => f.stage?.who[sel]);
  const asset = useAsset(sel);
  const resolved = useResolved({ level: 'frame', id }).find((r) => r.asset.id === sel);
  const mood = useF(id, (f) => f.moods?.[sel]) ?? '';
  const strong = useF(id, (f) => f.strong?.[sel]) ?? LOOK_START;
  const real = useF(id, (f) => !!f.stage?.n);
  const edit = useEditFrame(id);
  const film = useFilmActions();

  const stand = (fields: Partial<Standing> | null) =>
    edit((f) => {
      const who = { ...f.stage!.who };
      if (fields) who[sel] = { ...who[sel]!, ...fields };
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
        <NumberField
          inline
          label="Height"
          unit="cm"
          min={1}
          max={250}
          title={`Saved with ${asset.n}, for every frame`}
          disabled={busy}
          value={Math.round(tall * 100)}
          onChange={(cm) => {
            if (!cm) return;
            film.editAsset(sel, { tall: cm / 100 }, { merge: `tall:${sel}` });
            stand({ h: cm / 100 });
          }}
          data-sth="h"
        />
        <NumberField inline label="Above the floor" unit="cm" min={0} max={250} disabled={busy} value={Math.round((person.y ?? 0) * 100)} onChange={(cm) => cm !== '' && cm >= 0 && stand({ y: cm / 100 })} data-sth="y" />
        <Button disabled={busy || !commands} onClick={() => commands?.lookAt(sel)} data-a="stageAim">
          Look here
        </Button>
        <Button disabled={busy} onClick={() => stand(null)} data-a="stageOut">
          Take out
        </Button>
    </PoseControls>
  );
}
