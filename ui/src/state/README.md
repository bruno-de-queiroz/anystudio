# Shared state

`<Providers backend={...} finish={...}>` gives four contexts: film, selection, jobs, overlay.
Each holds a store that never changes, so a context change never draws anything.

## Read

A selector draws the component only when its own part changed (lists and objects are compared one level deep).

    const ask = useFilm((s) => s.project.frames.find((f) => f.id === id)?.ask);

Ready ones: `useFrame`, `useAsset`, `useFrameIds`, `useResolved`, `useFrameJob`, `useSelection`, `useOverlay`.
Values that cost time are in `selectors.ts`, kept per project object.

## Change

Named actions. Only what changed is a new object. Undo, saving and out-of-date marks follow by themselves.

    const film = useFilmActions();
    <input onChange={(e) => film.editFrame(id, { ask: e.target.value }, { merge: `ask:${id}` })} onBlur={film.endStep} />

For a model function without an action: `film.change('Add state', (p) => addState(p, asset, { n }).project)`.
What a job made goes in with `film.result` or `film.addPicture`, so that no undo takes it away.

## No needless drawing

A list reads ids, each `memo` row reads its own things.

    const Row = memo(({ id }: { id: number }) => <li>{useFrame(id)?.ask}</li>);
    useFrameIds().map((id) => <Row key={id} id={id} />);

Progress never goes through React:

    const bar = useRef<HTMLDivElement>(null);
    useProgress(job.uid, bar); // sets --p and aria-valuenow

`useResolved` keeps the old value while only other states of an asset change: read the asset with `useAsset`.
