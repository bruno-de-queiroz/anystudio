import type { ReactNode } from 'react';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section data-section={title} style={{ padding: '12px 20px', borderBottom: '1px solid var(--line)' }}>
      <h2 style={{ fontSize: 13, margin: '0 0 10px', color: 'var(--dim)' }}>{title}</h2>
      {children}
    </section>
  );
}

/** The old markup of the app, as text, beside the component. */
export function Compare({ old, width = 400, children }: { old: string; width?: number; children: ReactNode }) {
  const box = { width, border: '1px dashed var(--line)', padding: '14px 16px', containerType: 'inline-size' as const };
  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div data-old="" style={box} dangerouslySetInnerHTML={{ __html: old }} />
      <div data-new="" style={box}>
        {children}
      </div>
    </div>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>{children}</div>
);
