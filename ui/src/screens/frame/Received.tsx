import { memo, useEffect, useState } from 'react';
import { Collapsible } from '../../components';
import { useMake } from '../../make';
import { useFilm } from '../../state';

const Text = ({ id }: { id: number }) => {
  const make = useMake();
  const project = useFilm((s) => s.project);
  const [text, setText] = useState('');
  useEffect(() => {
    let gone = false;
    const wait = setTimeout(() => {
      const show = (t: string) => void (gone || setText(t));
      make.received(id).then(show, (e: unknown) => show(e instanceof Error ? e.message : String(e)));
    }, 150);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [make, project, id]);
  return <div className="tw:text-sm tw:whitespace-pre-wrap tw:text-dim">{text}</div>;
};

export const Received = memo(function Received({ id }: { id: number }) {
  return (
    <Collapsible label="What the image model receives" data-received="">
      <Text id={id} />
    </Collapsible>
  );
});
