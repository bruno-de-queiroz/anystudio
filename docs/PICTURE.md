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
   - The panorama of a room with corners is painted flat, once and in one go (`/anystudio/room`, and the nodes **AnyStudio Unwrap** and **AnyStudio Wrap** in anybody's own workflow). `sides.py` cuts every wall, the floor and the ceiling out of the photo and all saved views, straightens each of them, and lays them on one sheet like a box that is cut open: the four walls in a strip, the ceiling above, the floor below, with gaps between the rows. The gaps matter: without them the strip of walls runs into the floor. What no picture shows is an even blur of the colours around it, moulding and skirting board go on along the walls, and the beams of a ceiling go on across it. Qwen paints the sheet once; the text model first says what the room is made of, because a wall that is only a blur becomes something else without the words. AnyStudio Wrap then only cuts the sides out and puts them together without the gaps, nothing is painted again. A photo that is painted on a 360° picture bends every straight line, so doors stood crooked. The panorama is there to say where everything is: it can be small, and its light does not matter.
   - The panorama stays with the measured room, so *Measure again* also makes a new one, and so does another width, depth or height under the camera view, or a view that is saved from another camera. The depth and the walls of such a view are measured first (`/anystudio/depth`): the wall behind the photo is only a guess until a view has seen it, and the room then follows what was measured. On the page of the scenario, the tab *Panorama* shows the camera view with a small picture of it, and *Paint again* makes another one.
   - A closed room that is not a box is painted the same way (`graphs.any_room`), only with more walls in the strip, and a floor and a ceiling in the shape of the room. The user sets its corners on a plan (`RoomPlan`), and `loop` keeps them; four straight walls are a box, without `loop`. Or they are looked for, when `loop` is empty: the user gives the largest width and depth and the height, and `corners.py` finds the corners from that and the measured surfaces of all pictures (**AnyStudioCorners**), and moves them until the lines of the walls lie on the edges in the pictures. The height also says how high the camera of the photo stood. `anyroom.py` lays out the sheet and puts the room together again. Every wall there is one flat print: each picture says itself where the wall ends, and of a cabinet that stands at it only the front is laid on, seen straight from ahead (`anyroom._fronts`). The sheet is painted once, by Qwen with a LoRA that was trained for it (`picture_flat`): it takes away what is left of depth, light and shadow and finishes what no picture shows. A room that turns out to have four walls gets the sheet and the words of a box, without that LoRA. The corners are as good as the measured lens of the photo: in made-up test rooms they were mostly 5 to 40 cm off. Once they are there they are taken as they are. Pictures whose cameras do not agree are moved along each wall until its lines match (`anyroom._together`), and of two pictures that show a wall about as well the earlier one is believed, because later views were painted from the earlier ones.
   - An open place is a sphere with a radius, and its panorama is made by the same route and the same two nodes, with `shape` on *sphere* (`sphere.py`, `graphs.around`). A 360° picture bends everything above and below the horizon, and models paint it badly there. So the draft has three flat pieces apart from each other: a strip that goes all the way around at eye level, the ground from straight above and the sky overhead. The photo, and all other views of the place, lie on the pieces where they belong, the rest is magenta, because green is also the colour of grass. Only the sky piece has the colour of the photo's upper edge, because the model leaves it unpainted now and then. Qwen paints the sheet once, and AnyStudio Wrap puts the pieces together to a 360° picture, nothing is painted again. The draft is the only reference: with the photo beside it, the photo was painted into the place a second time. The middle of the photo stays, its border is free almost from the start (`free`), or a line is left around it. The horizon comes from the distances of the ground (`look.horizon`), not from its surface, because grass and moss lean toward the camera. Both ends of the strip are there twice and are made the same at every step (AnyStudioEnds).
   - In the view of the new camera, what the photo shows stretched more than 3 to 1 becomes a hole. When the photo misses more than a third of the view, that part is laid on the walls from the panorama.
   - The panorama only says where everything is. The place of a frame and a new view are painted from nothing in one go (`roomAsk`): a `depth` picture of what the measured room and its props are from that camera, for the ControlNet, which is let go after 60% of the steps; and as references the good pictures of the room that show those walls, a piece of its wall and of its floor straight from the front, as the panorama has them, and the sheets of the props. What the camera sees of the panorama is never a reference: it would be painted again as it is, with all its smears. It is only read (`room`): `{inside}` in the words becomes two or three lines of the text model about what is seen there and where. In the first quarter of the steps `prompt` is said beside `late_words`, without any picture, or the camera of a good picture often wins. The references are never larger than 1 megapixel: at 2, a picture of 2 megapixels turns white where `depth` is white. With a shift of 3 more of the steps settle where everything is, or boards and mouldings stay faint.
   - An open place that is seen from a side of which there is no picture yet: the photo is the only reference, and the words say to turn around (`TURNED`). What the user says is there wins over the panorama, which only guessed it: just its sky is read (`{sky}`), and the ground from the photo (`{ground}`), and the text model describes the rest from the user's words (`{far: …}`). With all of the panorama described, a village was left out because the words also said there was only the sea; with the village alone in the words, the lighthouse of the photo was painted again. In `depth` the ground of an open place goes on for 200 m and is grey by 1 / distance, and the words say at which height the horizon is: when the ground ended at the radius, its edge was painted as the horizon, too low.
   - A window is a black hole in `depth`, and only when the camera sees one the words name it and `{outside}`, one more line of the text model. In a drawn style the hole alone gave a bare wall, and the words alone a frame with wall in it. A window is what is seen more than 3 m behind a wall, or a niche of 12 cm and more in it (`windowsIn`): bright glass is often measured as a surface, and then the wall was painted without its window. A niche is measured from its own wall, which can be off as a whole. When it goes on beyond the edge of the picture the words say so (`goesOn`), or it is painted smaller and whole. A thing of which only a sliver is in the picture is not named at all (`namedOf`), or all of it is painted. A view that is made again does not get its own earlier picture (`withoutPicture`): its surfaces became rougher each time.
   - A rug would not be seen in `depth`, so there it lies 6 cm above the floor. Its sheet is one view from straight above, and for that sheet its part of the photo is straightened first (`media.above`).
   - When props were extracted from a scenario, its room is emptied before anything else is painted (`emptyRoom`), after the last of their sheets, so that the panorama is painted once. Only their boxes, with some room around them, are painted from nothing (`place` and `spots` with `control` 0), so the walls cannot move: the camera and the box of the room are kept, and only the surface is measured again (`/anystudio/depth`). The words name the props and list what may stand on them (`clearedRequest`): with the names alone a vice stayed in the air, with descriptions of the props a rug was cut in half. With `euler` one seed in three painted harsh, blotched walls. With the boxes filled green the furniture is always gone, but so is the radiator behind it, and the corner of the room moved. What still has its edges in its box (`stillThere`) is taken out again, up to three times. Saved views are emptied in the same way when they are painted into the panorama. The scenario keeps its own picture; the emptied ones are only used for the 3D view.
   - An extracted prop stands exactly where the photo shows it (`seat.py`, `/anystudio/seat`): its measured shape is moved, turned and made larger or smaller until it covers what differs between the photo and the emptied photo, as far away as the photo was measured there. A box in the photo alone gives a place that is up to a metre off. On the page of the scenario its props cannot be moved. They can be while another view than the main one is edited: its recipe carries what was moved (`camera.props`) until **Save view** gives it to the scenario (`keepMoves`), and until then the panorama is painted without that view. They can be moved in a frame too, which keeps only what was moved there (`movedIn`).
   - The photo of a room shows a thing from one side only. In a room that was emptied, all its props are drawn from their shapes, and the view on the screen shows only them and the panorama on the walls: the surface of the photo would tear and double it. In any other room, a pinned prop that has a sheet and is seen from more than 15° aside, or was moved, is taken out of the measured room (`propsAside`, `partOf`). In its place its own shape is drawn, in perspective (`propCards`, `drawSolid`). `solid.py` measures that shape once for each sheet: MoGe sees every view of the sheet alone, and the two views of a corner are turned until their size, their outline and their faces fit the front and the side view, which also tells how deep the thing is. The nearest corner is drawn first and has the outline, and the other one only fills what is missing inside of it: two views never fit to the pixel, and a chair got torn arms. A slit that none of them shows, for example under an armrest, is closed, but an opening in a shelf stays open. A sheet sees seats and shelves from low down, so their points are far apart: they hold together where the height stays the same from row to row, or a sofa would be painted with a tray in its hole; from beside and from behind (`sidesTo`) the straight views of its side and its back are put together, where the sheet has a back and the camera is not much higher, as only the corners show the seat of a stool; of the second one what its eye hardly sees (`firm`) is left out, or it stands out as spikes. After a change of how props are drawn `DRAWING` goes up, so that the kept views of a place are made again. Without a shape, for example when a sheet has no six views, the photo stays as it is. A prop less than half a metre from the camera is left out. It is in the greys of how far it is in `depth`. Furniture has its back to the nearest wall (`fromWall`): no model that was tried can tell which way a chair looks. Up to four sheets are references, those of the things that fill most of the picture (`shownOf`), and the other props are only named with their description, or a small radio becomes a clock. What is hidden behind something is not named, or it is painted all the same. `prompt` names them too, with how they look: from the name alone a workbench became a shelf and a blue rug a yellow one. When the edge of the picture cuts one off the words say so, or it is moved until it is seen whole. In an emptied room the surface of a photo less than a metre from the camera is left out of `depth`: it is torn there. The greys of `depth` start at the nearest prop: when a chair and the sofa behind it are both white, the chair becomes a ghost.
   - The sampler is `dpmpp_2m_sde`: with `euler` some seeds stay white at the borders, with `euler_ancestral` some are soft. The words matter too: called a draft, a painted room ends in ragged strokes on paper, and a door or a window that is only mentioned is painted.
   - Without a closed room it is as before: `view` with its holes in `spots`.
   - `place` is then the photo and the panorama as seen from the eye of the photo towards the same spot. Outdoors there are no walls to lay it on, so there it stays the photo.
3. **People**: `people` are painted into `place` (or into what step 2 made of it) one after the other. Without a `prompt` step 2 is left out, also when there are no people: a frame of only its place is that place, painted once.
   - Only the part `at` is painted, enlarged to about one million pixels, and goes back with a soft edge, an eighth of its height wide at the sides: the painted part is a little darker than the place, and with a narrow edge that shows as a box in a smooth sky.
   - The model gets that part, `look` (the person from the side that is seen) and `lines` (the pose). `{pose}` in the words becomes a sentence that the text model writes about `body`, the mannequin in the same pose.
4. **Lifelike**: real skin, cloth and surfaces, nothing moves.
5. **Faces**: each small face is painted again from its reference.

A frame with **MiniMax H3 Image** in a place that has a panorama takes none of steps 3 to 5. It is one pass of step 2 (`place/whole.ts`, `wholeView`):

- `image1` is what the camera sees of the panorama, with the props in their shapes and every person as a grey figure. What stands in front of a figure hides it. The sheets of the people follow, from left to right.
- Then comes a page with the props that the camera sees, the largest six (`propsPage`): each one cut out of its sheet, from the side that is nearest to what the camera sees, and a large one from the front too. The model copies the view almost pixel by pixel. Without this page it took torn edges for the shape of a shelf; the words alone, that the view is only a rough preview, changed nothing. One page costs about 4 seconds, the sheets one by one 10 seconds each.
- In a closed room `image1` is a plan (`@plan`, `plan.py`, `/anystudio/plan`): the same view, drawn from a version of the panorama in which every wall, the floor and the ceiling has one plain colour. Straight joints between boards, windows, pictures, lamps, beams and mouldings stay. The panorama itself is not changed. A wall has few pixels there, and a view makes its grain about five times as large. The model takes that for the real texture: plaster became leather, whatever the words said. From a plain surface it paints the material as fine as the photo shows it. A depth picture in its place did not work: then the camera of the photo wins.
- The words say that it is only a plan of the space, and that the materials come from the photo. They also say that everything else it shows is there in the finished picture, or pictures and hooks on the walls go. The plan is always sharpened: from a soft one, the model follows another reference that is sharper.
- The materials are read from the panorama and the photo by the small text model (`MATERIALS` in `graphs.py`), and `pipeline.told` puts only the surfaces that this camera sees (`surfacesSeen`) in the place of `{made: ...}`. A surface that is named but not seen gets painted: a ceiling came into a close-up, and a white post into a bare wall. For the same reason a window is only named when one is seen (`seesWindow`), and beams only with the ceiling.
- The sentence that everything on the walls stays has to follow the materials. Without it, a wall of plaster had no window, lamp or pictures any more.
- Once the words name the walls and the floor, large things that no word names go too. Props are named with their page. Furniture that is still a part of the panorama is named by the small text model, which looks at the plan (`STANDING`, `{things: ...}`). Without that, a furnished room was empty. It names no colours: a picture that it called black became a black canvas.
- The photo of the scenario goes last, for its colours and its fine detail, with the words that its camera and layout are not copied. Without it, and without colours in the words, the walls turned brown. It costs about 7 seconds.
- An open place (the sphere) gets a plan too: the panorama without its grain, smoothed the same everywhere, because it has no sides. Smoothed twice, it was so soft that the model took the camera of the photo.
- There the small text model names what the ground is made of (`GROUND`), and looks at the plan for open water and for the large things that stand there (`OUTSIDE`, `{if water: ...}`, `{things: ...}`). Without the things, a lighthouse and a shore were gone in one frame.
- Sky and water are only named when the horizon is in the picture (`surfacesSeen`), or the model steps back until it sees them.
- The light of the scene is not sent for an open place: it is in the panorama. In words, "soft dawn from the left" became a sun on the left of every camera. The own light of a frame is sent.
- The plan is sharpened, but only the place: a sharpened figure gets a third arm, and the props are not soft. What a long lens enlarges is smoothed before, or the wall gets a grid of small crosses. Hardly anything gets darker or brighter than what is beside it, or windows and trees are painted with a white line around them.
- The words are the same for every frame. They say in one sentence each what the picture alone does not settle: how a person stands, where each arm goes, and who is seen from behind (`figureWords`, `facing`). They come from the figure, no text model reads it.
- Nothing is named that the camera does not see. With shoes, a floor or a ceiling in the words, a close-up became a full view of another room; with a window in the light note, a window was painted into a bare wall.
- The light of the scene or the film is sent as a slight tint. A lamp, a window or plain daylight, and the colours of the film, are in the panorama already and stay out. What is said of the frame itself is always sent, and relights the place.
- Without a panorama, people are still painted by Qwen.
- It is the model of every such frame as long as none is chosen for the film and its files are there (`frameModel` in `from-model.ts`).

Steps 3 and 5 put back the part they have painted. Nothing else is laid in or stitched.

## Inputs

| Input | Type | Meaning |
|---|---|---|
| `model` | choice | Qwen Image 2.1, Flux 3 Klein, P-Image, MiniMax H3 Image |
| `prompt` | text | what to paint |
| `width`, `height`, `seed` | number | |
| `image1` ... `image16` | IMAGE, optional | references |
| `poses` | IMAGE, optional | skeletons, for the ControlNet |
| `depth` | IMAGE, optional | how far everything is, near is white. Only Qwen Image 2.1 follows it, with its ControlNet |
| `late_words` | text, optional | with `depth`: what is said of the images. `prompt` is said beside it in the first quarter of the steps, and sees none of them. |
| `room` | IMAGE, optional | with `depth`: a picture that `{inside}`, `{there}`, `{sky}` and `{outside}` in the words are read from. It is not painted from. `{ground}` is read from the first picture. `{far: a village}` is described by the text model from its words alone |
| `control` | number, 0 to 2 | strength of the ControlNet. Lower keeps closer to the references, higher to the poses. With `place`, `spots` and no `poses` it says how much of the cut-outs is kept |
| `loras` | text (JSON) | `[{"name": file, "on": true, "strength": 1.0}]`, in the order in which they are applied |
| `place`, `spots` | IMAGE, optional | the place, and where something new belongs |
| `view` | IMAGE, optional | the place from the wanted camera, with holes |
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
- Between two different pictures it forgets every part that only exists inside the node. So the workflow of the app also has the loaders outside, with the same inputs and connected to nothing.
- Pictures go in as links, not as data, for the same reason.
- A place is painted in three parts: its depth and its words, then its pictures, then the last steps on a model without the ControlNet. Only such a model keeps the pictures in its cache, and each part needs its own noise.
- A missing optional file (the ControlNet, a LoRA) leaves its part out and never stops the picture. A missing model says which file it needs.
