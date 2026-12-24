# Screens

One folder each, with an `index.tsx`. The shell imports these names and gives these props:

| Folder | Export | Props |
|---|---|---|
| `timeline` | `TimelineScreen` | none |
| `film` | `FilmScreen` | none |
| `scene` | `SceneScreen` | `scene` |
| `frame` | `FrameScreen` (its tabs are inside) | `id` |
| `clip` | `ClipScreen` (for `frame` to show) | `frame` |
| `asset` | `AssetScreen`, in a full dialog | `asset`, `state?`, `onClose` |
| `library` | `LibraryScreen`, in a full dialog | `onClose` |

The ids are there in the film: the shell checks the address. The sheet under the timeline is a flex column that
scrolls and has no padding; a screen with columns gives each `tw:overflow-auto tw:px-16 tw:py-14`.

## Reading

`useFilm(s => ...)`, `useFrame(id)`, `useAsset(id)`, `useFrameIds(scene?)`, `useResolved(place)`, `useSelection`,
`useFrameJob(frame)`, `useJobs`. Select the smallest thing that is shown. What is open comes from the props and the
address, and `useGo()` (in `routes.ts`) opens something else.

## Changing

`useFilmActions()`. A typed field passes `{ merge: 'field:id' }` and calls `endStep` on blur, so that one field is one
undo step. A model function without an action goes in `film.change(name, p => ...)`.
A delete says so with `useOverlayActions().toast({ text, undo: () => film.undoStep(step) })`.
A question: `useOverlayActions().open('confirm', { title, action, danger, lines, run })`, see `shell/Dialogs.tsx`.

## Making

Only `useMake()` (in `make/`): no screen builds a prompt, a graph or a job. It shows its own errors.
What only the frame screen asks for is `FrameMore` (`frame/more.ts`, made in `make/more.ts`). Its "new asset" and
"library" open `shell/Choose.tsx` (the asset editor, or the assets there are), which gives back the asset and the state.

## No needless drawing

A list reads ids; each row is a `memo` component that reads its own things. Callbacks to rows are stable.
A progress bar uses `useProgress(uid, ref)`, which never goes through React.

## What to use

| For | Use |
|---|---|
| a picture or canvas with its buttons | `PictureStage` |
| making a picture or clip | `GeneratePanel` |
| assets to choose or browse | `AssetPicker`, `AssetGrid`, `AssetTile` |
| pictures of the film to choose | `PicturePicker` |
| who is in a scene or frame | `ReferenceList`, `StateSelect` |
| the camera | `CameraPanel` |

A screen never builds its own button, field, dialog, tab or menu, and writes no classes for what a component does:
it only places things. What is looked for in tests gets a `data-*` attribute (`data-a="..."` on buttons), which every
component passes on. Keys that mean something of their own (the 3D view) sit under `data-own-keys`, so that Ctrl+Z
stays there.
