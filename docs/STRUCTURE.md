# Structure

## Assets, states and views

    Asset 1 --- n State 1 --- n View
    Frame n --- n State        (a link; a scene and the film show what their frames use)

- **Asset**: who or what it is. Name, type, usual look, height, weight, width, and a note for every use.
- **State**: how it is at one time. Name, wardrobe (characters) or light and weather (places), a note, and its views. It can have its own look and size; what is empty comes from the asset. Every asset has at least one state, and the first one is the default. All types have states: a character "At home" and "1990s", a kitchen "Day" and "Night", a watch "New" and "Broken".
- **View**: one picture of a state: the sheet, the face close-ups, the back. The first view is the main one.
- **Link**: a frame uses a state. Only frames have links; the drawers of a scene and the film list what their frames use, once each. Nothing links to a view. The app chooses the views that fit the camera and the model.

Rules:

1. One asset is in a frame in one state. Assets are added and taken out in a frame, never in a scene or the film. A new frame starts with the characters, scenario, light and style of the frame before it in its scene. A film that still has assets on the film or a scene gets them moved into its frames when it is opened.
2. A frame has one scenario. In the data its type is still `Background`, and its files are in `backgrounds/`. The props that belong to a scenario, and where they stand, are kept on its state (`props`).
3. What the models get about an asset comes from its state: views, look, size, and the wardrobe as text that names the picture it belongs to.
4. Changing a state makes the pictures of the frames that link to it out of date, and no others.
5. Versions belong to a state. Deleting a state that is in use asks which state takes its place.
6. Links use ids. A new name changes nothing else.

The types are in `ui/src/model/types.ts`. That file and this page change together.

## The interface

TypeScript and React in `ui/`, built by Vite into `app/ui.js` and `app/ui.css`. The built files are in the repository, because ComfyUI users install without Node. The app has its own page, so nothing depends on the interface of ComfyUI.

- `model/`: plain functions on the data, no React and no DOM. All reading of links and states goes through here.
- `api/`: talks to our own routes. Every answer is checked with zod.
- `components/`: the shared parts, in three sizes. A screen never builds its own button, field, tile, dialog, tab, picker or menu.
- `screens/`: put organisms together for one route.

### Atoms, molecules, organisms

| Folder | What it is | Knows about | Examples |
|---|---|---|---|
| `components/atoms` | one control or sign, can't be split in a useful way | nothing | Button, Icon, Input, Select, Checkbox, Slider, Badge, ProgressBar |
| `components/molecules` | a few atoms that do one job together | plain values | Field, SeedField, ModelSelect, LoraList, StateSelect, AssetTile, ReferenceItem, VersionStrip, Segmented |
| `components/organisms` | a whole part of a screen | the model types of the app | GeneratePanel, AssetGrid, AssetPicker, ReferenceList, PictureStage, CameraPanel, AssetDialog |

- Imports go one way: organisms use molecules and atoms, molecules use atoms, atoms use only the packages. The linter checks it.
- Only screens and organism containers load data or know the route. Everything below gets props and gives events back.
- One file for each component. A look that is needed twice is a variant of the component, not a copy of its classes.

### Packages

| Package | Job |
|---|---|
| `@ui-sdk/react`, `@ui-sdk/core` | behaviour and accessibility of the atoms and molecules: dialog, menu, select, tabs, slider, tooltip. We give them the looks |
| `tailwindcss` | the looks. The colours, sizes and spacing are in `ui/src/theme.css`. Its reset stays off; the few element rules are in `ui/src/base.css` |
| `@tanstack/react-query` | what comes from the server: films, models, LoRAs, running jobs |
| `@tanstack/react-router` | which film, scene, frame or asset is open. It uses the part after `#`, because ComfyUI serves the page as a plain file |
| `@tanstack/react-form` | the forms: asset, state, generate |
| `zod` | checks film files and answers of the server, and gives the TypeScript types |
| `oxlint` | the linter |

The open film itself is one store with undo, not a query: the app owns it and saves it.

### State and drawing

- Shared state comes from contexts, never from globals or props handed down through many levels. One context for each concern: film, selection (what is open), jobs (what is being made), dialogs and toasts.
- A context holds a store that never changes, not the data. Components read with a selector, `useFilm(s => ...)`, and draw again only when their own part changed. A new prompt letter must not draw the timeline.
- Changes are named actions on the store. They return new objects only for what changed, so everything else keeps its identity.
- Values that cost time (resolved links, prompts, flow curves) are memoized on their inputs, once, in a selector or a hook. Lists have stable ids as keys, and their rows are `memo` components that get plain values or stable callbacks.
- `useMemo` and `useCallback` stand where a memo component or an expensive value needs them, not everywhere.
- Progress ticks and dragging in the 3D view don't go through React: they draw on their canvas or set a CSS variable, and the store gets the result at the end.
- Logic without a screen lives in `lib/` as pure functions: flow, poses, stage.

### No repeats

Every rule, text, number and look has one place. Before writing something new, look for it in `model/`, `lib/` and `components/`. When a second place needs it, move it there and use it in both.

## Films of earlier versions

The app saves format 2. A film in format 1 is changed when it is opened, and the old file is kept as `project-v1.json` the first time the film is saved.
