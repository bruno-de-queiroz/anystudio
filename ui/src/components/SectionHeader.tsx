import type { ReactNode } from 'react';

/** A label row with its button or count on the right. */
export function SectionHeader({ title, htmlFor, children }: { title: string; htmlFor?: string; children?: ReactNode }) {
  return (
    <div className="lb">
      {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <span>{title}</span>}
      {children}
    </div>
  );
}
