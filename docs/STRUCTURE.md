# Structure

## Assets, states and views

    Asset 1 --- n State 1 --- n View
    Frame n --- n State        (a link; scenes and the film have links too)

- **Asset**: who or what it is. Name, type, usual look, height, weight, width, and a note for every use.
- **State**: how it is at one time. Name, wardrobe (characters) or light and weather (places), a note, and its views. It can have its own look and size; what is empty comes from the asset. Every asset has at least one state, and the first one is the default. All types have states: a character "At home" and "1990s", a kitchen "Day" and "Night", a watch "New" and "Broken".
- **View**: one picture of a state: the sheet, the face close-ups, the back. The first view is the main one.
- **Link**: a film, a scene or a frame uses a state. Nothing links to a view. The app chooses the views that fit the camera and the model.

Rules:

1. One asset is in a frame in one state. A link of the frame wins over one of its scene, and that one over one of the film. A frame can leave out what it inherits (`skip`).
2. A frame has one background.
3. What the models get about an asset comes from its state: views, look, size, and the wardrobe as text that names the picture it belongs to.
4. Changing a state makes the pictures of the frames that link to it out of date, and no others.
5. Versions belong to a state. Deleting a state that is in use asks which state takes its place.
6. Links use ids. A new name changes nothing else.

The types are in `ui/src/model/types.ts`. That file and this page change together.

## The interface

TypeScript and React in `ui/`, built by Vite into `app/ui.js`. The built file is in the repository, because ComfyUI users install without Node. The app has its own page, so nothing depends on the interface of ComfyUI.

- `model/`: plain functions on the data, no React and no DOM. All reading of links and states goes through here.
- `components/`: the shared parts. A screen never builds its own button, field, tile, dialog, tab, picker or menu. When two screens need the same thing, it moves here.
- `screens/`: put components together.

The old scripts in `app/` are replaced screen by screen. After each step the app works and all tests pass:

1. Tools, model with the move from the old file format, shared components.
2. Library, asset page and asset editor, with states.
3. Frame: references with their state, picture, generate row.
4. Camera: view and floating panel, the same component for frames and assets.
5. Film, scenes, timeline, clips.
6. Engine and 3D stage as typed modules. The old scripts are gone.
