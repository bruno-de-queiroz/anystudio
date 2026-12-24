import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import type { DataProps } from './data';

export interface PressableProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>, DataProps {
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  ref?: Ref<HTMLButtonElement>;
}
