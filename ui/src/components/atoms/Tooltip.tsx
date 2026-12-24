import { Tooltip as Base, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip';
import type { ReactElement } from 'react';
import type { DataProps } from './data';

export interface TooltipProps extends DataProps {
  text: string;
  /** One element that can take a ref and the handlers. */
  children: ReactElement;
}

export function Tooltip({ text, children, ...rest }: TooltipProps) {
  return (
    <Base>
      <TooltipTrigger render={children} />
      <TooltipContent
        sideOffset={6}
        className="tw:pointer-events-none tw:m-0 tw:max-w-260 tw:rounded-md tw:border tw:border-line tw:bg-field tw:px-10 tw:py-8 tw:text-sm tw:leading-[1.4] tw:text-ink"
        {...rest}
      >
        {text}
      </TooltipContent>
    </Base>
  );
}
