import type { ReactNode } from 'react';
import { Button, CheckField, TextAreaField, TextField } from '../../../components';
import { MADE, type MadeType, type View } from '../../../model';
import { SizeFields } from '../sizes';
import type { Fields } from './draft';

interface Props {
  type: MadeType;
  value: Fields;
  onChange: <K extends keyof Fields>(key: K, value: Fields[K]) => void;
  isNew: boolean;
  main: boolean;
  onChip: (name: string, words: string, multi: View['multi']) => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function ViewFields({ type, value: v, onChange, isNew, main, onChip, disabled }: Props) {
  const texts = MADE[type];
  return (
    <div className="tw:grid tw:content-start tw:gap-13" data-fields="view">
      {isNew ? (
        <>
          <TextField label="Name" maxLength={40} value={v.n} onChange={(x) => onChange('n', x)} disabled={disabled} data-ck="n" />
          <SizeFields type={type} value={v.size} onChange={(x) => onChange('size', x)} disabled={disabled} />
          <TextAreaField label="Description" maxLength={200} placeholder={texts.description} value={v.look} onChange={(x) => onChange('look', x)} disabled={disabled} data-ck="look" />
          {type !== 'Character' && (
            <TextAreaField label="How to use it" note="For every frame. A frame can have its own instead." maxLength={200} placeholder="For example: only the jacket, or: always closed" value={v.how} onChange={(x) => onChange('how', x)} disabled={disabled} data-ck="how" />
          )}
          {texts.wear && <TextAreaField label={texts.wear} maxLength={160} value={v.wear} onChange={(x) => onChange('wear', x)} disabled={disabled} data-ck="wear" />}
        </>
      ) : (
        <>
          <TextField label="Label" maxLength={40} placeholder="A short name for this view" value={v.label} onChange={(x) => onChange('label', x)} disabled={disabled} data-ck="vn" />
          <div>
            <TextAreaField label="What the view shows" maxLength={300} placeholder={main ? texts.shows : type === 'Background' ? 'What to add there: for example a bunk bed, a metal locker and a small window' : 'For example: sitting on a chair, seen from the left'} value={v.say} onChange={(x) => onChange('say', x)} disabled={disabled} data-ck="say" />
            {!main && texts.views.length > 0 && (
              <div className="tw:mt-6 tw:flex tw:flex-wrap tw:gap-6">
                {texts.views.map(([name, words, multi]) => (
                  <Button key={name} small disabled={disabled} onClick={() => onChip(name, words, multi)} data-a="vWord">
                    {name}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {type === 'Prop' && main && (
        <TextAreaField label="Forms it can take" maxLength={160} placeholder="For example: open, closed, lying flat" value={v.forms} onChange={(x) => onChange('forms', x)} disabled={disabled} data-ck="forms" />
      )}
      {isNew && type === 'Character' && (
        <CheckField label="This picture is already a character sheet" checked={v.sheet} onChange={(x) => onChange('sheet', x)} disabled={disabled} />
      )}
    </div>
  );
}
