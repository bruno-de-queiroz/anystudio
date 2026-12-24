import type { ReactNode } from 'react';
import { cx, IconButton, type DataProps } from '../atoms';

export interface PickerPicture {
  id: string;
  name: string;
  image?: string;
}

export interface PictureGroup {
  title?: string;
  pictures: PickerPicture[];
  chosen: string[];
  onPick: (id: string) => void;
  onDelete?: (id: string) => void;
}

export interface PicturePickerProps extends DataProps {
  label: string;
  groups: PictureGroup[];
  disabled?: boolean;
  empty?: string;
  actions?: ReactNode;
  onClose?: () => void;
}

export function PicturePicker({ label, groups, disabled, empty, actions, onClose, ...rest }: PicturePickerProps) {
  const shown = groups.filter((g) => g.pictures.length);
  return (
    <section
      className={cx('tw:grid tw:grid-cols-[minmax(0,1fr)] tw:gap-12', onClose && 'tw:mt-10 tw:rounded-lg tw:border tw:border-line tw:p-12')}
      aria-label={label}
      {...rest}
    >
      {(actions || onClose) && (
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
          {actions}
          <span className="tw:flex-1" />
          {onClose && <IconButton icon="x" label="Close" onClick={onClose} data-a="refC" />}
        </div>
      )}
      <div className={cx('tw:grid tw:grid-cols-[minmax(0,1fr)] tw:gap-12', onClose && 'tw:max-h-250 tw:overflow-auto')}>
        {shown.map((g, k) => (
          <div key={g.title ?? k}>
            {g.title && <div className="tw:mb-6 tw:text-sm tw:text-dim">{g.title}</div>}
            <div className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(104px,1fr))] tw:gap-8">
              {g.pictures.map((p) => {
                const on = g.chosen.includes(p.id);
                return (
                  <span key={p.id} className="tw:group tw:relative tw:block">
                    <button
                      type="button"
                      className={cx(
                        'tw:block tw:w-full tw:cursor-pointer tw:overflow-hidden tw:rounded-md tw:border-2 tw:bg-transparent tw:p-0 tw:hover:brightness-125 tw:disabled:pointer-events-none tw:disabled:opacity-45',
                        on ? 'tw:border-acc' : 'tw:border-transparent',
                      )}
                      aria-pressed={on}
                      aria-label={`Use ${p.name}`}
                      title={p.name}
                      disabled={disabled}
                      onClick={() => g.onPick(p.id)}
                      data-i={p.id}
                    >
                      <img className="tw:block tw:h-58 tw:w-full tw:rounded-sm tw:object-cover" src={p.image} alt="" loading="lazy" />
                    </button>
                    {g.onDelete && (
                      <IconButton
                        icon="trash"
                        label={`Delete ${p.name}`}
                        onClick={() => g.onDelete!(p.id)}
                        look="over"
                        className="tw:absolute tw:top-6 tw:right-6 tw:p-4! tw:opacity-0 tw:group-focus-within:opacity-100 tw:group-hover:opacity-100 tw:[@media(hover:none)]:opacity-100"
                      />
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
        {!shown.length && empty && <span className="tw:text-dim">{empty}</span>}
      </div>
    </section>
  );
}
