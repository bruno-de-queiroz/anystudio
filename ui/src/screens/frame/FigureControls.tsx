/* The picked figure: its pose, which way it faces, how tall it is and how high it stands. */
import { useId, useState } from 'react';
import { Button, IconButton, Input, NumberField } from '../../components';
import { POSE_LIBRARY, poseOf, tallOf } from '../../lib/poses';
import { useAsset, useFilmActions, useResolved } from '../../state';
import { useEditFrame, useF, type Standing } from './data';
import type { StageCommands } from './stage-slot';

const POSES: string[] = Object.values(POSE_LIBRARY).map((p) => p.name);

export function FigureControls({ id, busy, commands }: { id: number; busy: boolean; commands: StageCommands | null }) {
  const sel = useF(id, (f) => f.stage?.sel) ?? '';
  const person = useF(id, (f) => f.stage?.who[sel]);
  const asset = useAsset(sel);
  const resolved = useResolved({ level: 'frame', id }).find((r) => r.asset.id === sel);
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const shown = !!person && !!asset;

  // a change of a figure makes the picture out of date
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

  return (
    <div className="tw:grid tw:gap-10" data-stg="">
      {shown && (
        <>
          {character && <Pose key={`${sel}:${person.say ?? person.ps ?? ''}`} person={person} name={asset.n} busy={busy || !commands} onPose={(words, again) => commands?.pose(sel, words, again)} />}
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
            <span className="tw:text-dim">Turn</span>
            <IconButton icon="undo" label="Turn left" disabled={busy} onClick={() => stand({ t: (person.t + 315) % 360, hand: 1 })} data-a="stageTurn" data-t="-45" />
            <IconButton icon="redo" label="Turn right" disabled={busy} onClick={() => stand({ t: (person.t + 45) % 360, hand: 1 })} data-a="stageTurn" data-t="45" />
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
          </div>
        </>
      )}
      <small className="tw:text-xs tw:text-dim">
        {shown && character
          ? 'Describe any pose in your own words, or drag the yellow points: the one on the face turns the head. Drag the body to move the person.'
          : 'Click a person to pose them. Drag the view to look around, hold Shift to slide, scroll to move closer. The camera stays where it is.'}
      </small>
    </div>
  );
}

function Pose({ person, name, busy, onPose }: { person: Standing; name: string; busy: boolean; onPose: (words: string, again?: boolean) => void }) {
  const list = useId();
  const [words, setWords] = useState(person.say ?? (person.j ? '' : poseOf(person.ps).name));
  return (
    <form
      className="tw:flex tw:flex-wrap tw:items-center tw:gap-8"
      data-pose=""
      onSubmit={(e) => {
        e.preventDefault();
        if (words.trim()) onPose(words.trim());
      }}
    >
      <Input list={list} maxLength={200} value={words} disabled={busy} autoComplete="off" aria-label={`Pose of ${name}`} placeholder={person.j ? 'Set by hand. Describe another pose' : 'Describe the pose'} onChange={(e) => setWords(e.target.value)} />
      <datalist id={list}>
        {POSES.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Button type="submit" disabled={busy}>
        Set pose
      </Button>
      {person.say && !!person.j && (
        <Button icon="again" disabled={busy} onClick={() => onPose(person.say!, true)} data-a="poseAgain">
          Try again
        </Button>
      )}
    </form>
  );
}
