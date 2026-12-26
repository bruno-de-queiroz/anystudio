# One node makes every picture

Characters, props, scenarios, their views and frames are all painted by one ComfyUI node, **AnyStudio Picture** (`AnyStudioPicture`). It builds its own sub-graph from the model and the knobs. There is no other way to make a picture: no second route, no special graph for frames.

## The pipeline

Always the same steps in the same order. A knob that is off leaves its step out, and nothing else changes.

1. **References**: the pictures, in the order in which the prompt names them (`<image1>`, `<image2>`).
2. **Paint**: one pass of the chosen model.
   - `poses` given: the ControlNet of that model follows them. A pose is never told in words.
   - `place` without `poses` given: it already shows the place with every thing in it as a cut-out, and is painted over in its own size.
   - `view` given: its holes are painted, after `place`, the good picture of the same place.
   - `spots` given: only its white parts are new, everything else stays as it is.

   How the app paints a closed room from another camera:
   - Once for each place, its photo is enlarged three times and the things that were found while measuring are painted again close up, one by one (`/anystudio/sharp`). A camera that goes near them then sees clear doors and edges. A mistake in the photo itself, like a handle that touches nothing, stays: correct the photo.
   - Once for each room, its photo is laid on a green 360° picture and the green is painted (`place` and `spots`), once and in one go. `depth` is how far the walls of the measured room are all around, so that every corner of the panorama is where it is in the room. At each step `prompt` sees only the green picture and `late_words` only the photo: with the photo alone beside it some seeds stay green. Only the middle of the photo is kept to the last step, its border is released earlier and earlier (`soft`), so that no line is left around it. This panorama stays with the measured room, so *Measure again* also makes a new one, and so does another width, depth or height under the camera view. A place without walls is a sphere with a radius. On the page of the scenario, the tab *Panorama* shows the camera view with a small picture of it, and *Paint again* makes another one. A new view of the scenario is what its camera sees in the panorama; with what its text says to add there, painted at once. When the model leaves a part green, the panorama is painted again with another seed.
   - When a view of the scenario is saved from a camera that was moved, its depth and its walls are measured first (`/anystudio/depth`). The wall behind the photo is only a guess until a view has seen it: the room and its panorama then follow what was measured, so that corner meets corner. The picture of the view is laid on the walls, what stands before them is set in with its own shape, and the colours are scaled to the light of that place. The model then blends it in and may change only a little (`soft`), so that nothing is repeated and no light is invented. The panorama before that is kept (`bare`): each time all saved views are laid on it again.
   - In the view of the new camera, what the photo shows stretched more than 3 to 1 becomes a hole. When the photo misses more than a third of the view, that part is laid on the walls from the panorama.
   - The panorama only says where everything is, its colour and its light. The place of a frame and a new view are painted from nothing in one go (`roomAsk`), from what the measured room shows from that camera: a `depth` picture for the ControlNet, which is let go after 60% of the steps, the same view in coarse blocks as `<image1>`, and the good pictures of the room (the photo and the saved views, in the light of the panorama) that show those walls. Of each only the part that this camera sees too is sent (`sharedPart`), or a window beside it is painted as well. What stands in the room is taken off the walls of the panorama first (`clearedWalls`), or it would be there twice. What is less than 20 cm before a wall, like the frame of a window, belongs to it. In blocks nothing torn or blurred can be copied, and the floor close to the camera, where the panorama is stretched into streaks, is evened out first (`evenFloor`). `{made}` in the words becomes one line that the text model writes about the first of the good pictures: what the walls, the floor and the ceiling are made of. When no good picture shows this side, the line is read from the photo of the room (`room`), which the painter itself does not see, or the floor loses its boards. What is seen more than 3 m behind a wall is seen through a window (`throughWindow`): in `depth` it is a black hole, and only when the camera sees one the words name it and `{outside}`, one more line of the text model. In a drawn style the hole alone gave a bare wall, and the words alone a frame with wall in it. In the first quarter of the steps `prompt` sees the blocks and the good pictures, and beside it `first_words` only the blocks: without them the camera of a good picture often wins, without the good pictures thin things like chairs turn to glass. Then `late_words` are said, with only the good pictures: everything has its place by then, and squares cannot be painted any more. Taken away earlier, benches and steps are invented.
   - When props were extracted from a scenario, its room is emptied before anything else is painted (`emptyRoom`), after the last of their sheets, so that the panorama is painted once. Only their boxes, with some room around them, are painted from nothing (`place` and `spots` with `control` 0), so the walls cannot move: the camera and the box of the room are kept, and only the surface is measured again (`/anystudio/depth`). The words name the props and list what may stand on them (`clearedRequest`): with the names alone a vice stayed in the air, with descriptions of the props a rug was cut in half. With `euler` one seed in three painted harsh, blotched walls. With the boxes filled green the furniture is always gone, but so is the radiator behind it, and the corner of the room moved. What still has its edges in its box (`stillThere`) is taken out again, up to three times. Saved views are emptied in the same way when they are painted into the panorama. The scenario keeps its own picture; the emptied ones are only used for the 3D view.
   - The photo of a room shows a thing from one side only. In a room that was emptied, all its props are drawn from their shapes, and the view on the screen shows only them and the panorama on the walls: the surface of the photo would tear and double it. In any other room, a pinned prop that has a sheet and is seen from more than 15° aside, or was moved, is taken out of the measured room (`propsAside`, `partOf`). In its place its own shape is drawn, in perspective (`propCards`, `drawSolid`). `solid.py` measures that shape once for each sheet: MoGe sees every view of the sheet alone, and the two views of a corner are turned until their size, their outline and their faces fit the front and the side view, which also tells how deep the thing is. The nearest corner is drawn first and the other one fills what it does not show; a slit that none of them shows, for example under an armrest, is closed, but an opening in a shelf stays open. A sheet sees seats and shelves from low down, so their points are far apart: they hold together where the height stays the same from row to row, or a sofa would be painted with a tray in its hole; a side or the back is only used where no corner looks from there (`sidesTo`). Without a shape, for example when a sheet has no six views, the photo stays as it is. A prop less than half a metre from the camera is left out. It is in the greys of how far it is in `depth`, and sharp over the blocks of `<image1>`, for in blocks a shelf full of things becomes a quilt. Furniture has its back to the nearest wall (`fromWall`): no model that was tried can tell which way a chair looks. Up to four sheets are references, those of the things that fill most of the picture (`shownOf`), and the other props are only named with their description, or a small radio becomes a clock. What is hidden behind something is not named, or it is painted all the same. Only `late_words` name the sheets, and what `prompt` does not name comes after the first quarter: with more pictures in the first steps squares are painted.
   - The sampler is `dpmpp_2m_sde`: with `euler` some seeds stay white at the borders, with `euler_ancestral` some are soft. The words matter too: the picture is called heavily pixelated, or its squares are painted as stones; called a draft, a painted room ends in ragged strokes on paper, and a door or a window that is only mentioned is painted.
   - Without a closed room it is as before: `view` with its holes in `spots`.
   - `place` is then the photo and the panorama as seen from the eye of the photo towards the same spot. Outdoors there are no walls to lay it on, so there it stays the photo.
3. **People**: `people` are painted into `place` (or into what step 2 made of it) one after the other. Without a `prompt` step 2 is left out.
   - Only the part `at` is painted, enlarged to about one million pixels, and goes back with a soft edge.
   - The model gets that part, `look` (the person from the side that is seen) and `lines` (the pose). `{pose}` in the words becomes a sentence that the text model writes about `body`, the mannequin in the same pose.
4. **Lifelike**: real skin, cloth and surfaces, nothing moves.
5. **Faces**: each small face is painted again from its reference.

Steps 3 and 5 put back the part they have painted. Nothing else is laid in or stitched.

## Inputs

| Input | Type | Meaning |
|---|---|---|
| `model` | choice | Qwen Image 2.1, Flux 3 Klein, P-Image |
| `prompt` | text | what to paint |
| `width`, `height`, `seed` | number | |
| `image1` ... `image16` | IMAGE, optional | references |
| `poses` | IMAGE, optional | skeletons, for the ControlNet |
| `depth` | IMAGE, optional | how far everything is, near is white. Only Qwen Image 2.1 follows it, with its ControlNet |
| `first_words`, `late_words` | text, optional | with `depth`: what is said of `image1` alone in the first quarter of the steps, beside `prompt`; and of the other images alone after it, where `image2` is `<image1>`. An image that only `late_words` name is not seen before. With `soft` they are said at every step |
| `control` | number, 0 to 2 | strength of the ControlNet. Lower keeps closer to the references, higher to the poses. With `place`, `spots` and no `poses` it says how much of the cut-outs is kept |
| `loras` | text (JSON) | `[{"name": file, "on": true, "strength": 1.0}]`, in the order in which they are applied |
| `place`, `spots` | IMAGE, optional | the place, and where something new belongs |
| `view` | IMAGE, optional | the place from the wanted camera, with holes |
| `soft` | yes or no | what is grey in `spots` is kept for the first steps only, the brighter the shorter |
| `layout` | single, grid, turntable | how the subject is shown |
| `people` | text (JSON) | step 3: `[{"at": [x, y, width, height], "words": text}]`, far to near. With `"without"`, the same words without the look on the face, `"strength"` (0 to 10) says how strong that look is: 0 not at all, 1 as the words alone do it. Any strength other than 1 takes about half as long again |
| `look1`, `lines1`, `body1` ... `8` | IMAGE, optional | the pictures of each of them. `lines` and `body` are as big as the picture |
| `front`, `front_spots`, `front_words` | IMAGE, IMAGE, text, optional | things in front of a person or in their hands, on black; white where they are; and what is said about them. They are laid over the people and painted after them |
| `lifelike` | off, people, object, place | step 4, and what it looks after |
| `faces` | text (JSON) | step 5: who, and which `face` picture shows them |
| `face1` ... `face6` | IMAGE, optional | the references of the faces |
| `drawn` | yes or no | the picture is drawn or painted, so `lifelike` keeps its art style |
| `drawn_pose` | yes or no | a reference is a drawn skeleton as big as the picture (Flux 3 Klein needs to know) |

Output: `IMAGE`. Saving is left to a normal Save Image node, so the node also works in anybody's own workflow.

## What the app shows

The node knows nothing about characters or frames. Which knobs make sense is one table in the app:

| Knob | Character | Prop | Scenario | Frame |
|---|---|---|---|---|
| Model, size, seed, references | yes | yes | yes | yes |
| LoRAs: on or off, strength | yes | yes | yes | yes |
| ControlNet strength | turntable | | | |
| Lifelike | yes | yes | yes | |
| Single, Grid, Turntable | yes | yes | | |
| Face refining | yes | | | yes |
| Camera | yes | yes | yes | yes |
| Figures | turntable | | | yes |

## Models

One function for each model, with the same signature. It says what the model can do (`poses`, `place`, `view`), and the app greys out what it can't. A new model is one new function and one line in the table.

## LoRAs

- Each model has its own list. It starts with the LoRAs the model comes with here (the speed LoRA, for example), then the user's own, chosen from the files in `models/loras`.
- Every one has a switch and a strength. The app remembers them for each model in the film.
- An empty `loras` means the usual ones of the model at their usual strength.
- A picture that is painted over (`place` without `poses`, or `view`) takes no speed LoRA: in a few steps, parts of the cut-outs stay.
- With the speed LoRA off, the model takes its full number of steps. This is much slower, and the app says so.
- The LoRAs work on step 2. Lifelike and faces keep their own, tested setup.
- A LoRA whose file is gone is left out, and the app marks it.

## Rules for the sub-graph

- Ids inside the node are fixed. ComfyUI then keeps the loaded models when only the seed or the prompt changes.
- Pictures go in as links, not as data, for the same reason.
- A missing optional file (the ControlNet, a LoRA) leaves its part out and never stops the picture. A missing model says which file it needs.
