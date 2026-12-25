# One node makes every picture

Characters, props, backgrounds, their views and frames are all painted by one ComfyUI node, **AnyStudio Picture** (`AnyStudioPicture`). It builds its own sub-graph from the model and the knobs. There is no other way to make a picture: no second route, no special graph for frames.

## The pipeline

Always the same steps in the same order. A knob that is off leaves its step out, and nothing else changes.

1. **References**: the pictures, in the order in which the prompt names them (`<image1>`, `<image2>`).
2. **Paint**: one pass of the chosen model.
   - `poses` given: the ControlNet of that model follows them. A pose is never told in words.
   - `place` without `poses` given: it already shows the place with everybody and everything as cut-outs in their pose, and is painted over in its own size.
   - `view` given: its holes are painted, after `place`, the good picture of the same place.
   - `spots` given: only its white parts are new, everything else stays as it is.
3. **Lifelike**: real skin, cloth and surfaces, nothing moves.
4. **Faces**: each small face is painted again from its reference.

Nothing is cut out, laid in or stitched. Only step 4 puts something back: the face it has painted.

## Inputs

| Input | Type | Meaning |
|---|---|---|
| `model` | choice | Qwen Image 2.1, Flux 3 Klein, P-Image |
| `prompt` | text | what to paint |
| `width`, `height`, `seed` | number | |
| `image1` ... `image16` | IMAGE, optional | references |
| `poses` | IMAGE, optional | skeletons, for the ControlNet |
| `control` | number, 0 to 2 | strength of the ControlNet. Lower keeps closer to the references, higher to the poses. With `place` and no `poses` it says how much of the cut-outs is kept: 0 for close-ups, or the doll shows, 1 when people are small, or they grow |
| `loras` | text (JSON) | `[{"name": file, "on": true, "strength": 1.0}]`, in the order in which they are applied |
| `place`, `spots` | IMAGE, optional | the place, and where something new belongs |
| `view` | IMAGE, optional | the place from the wanted camera, with holes |
| `layout` | single, grid, turntable | how the subject is shown |
| `lifelike` | off, people, object, place | step 3, and what it looks after |
| `faces` | text (JSON) | step 4: who, and which `face` picture shows them |
| `face1` ... `face6` | IMAGE, optional | the references of the faces |
| `drawn` | yes or no | the picture is drawn or painted, so `lifelike` keeps its art style |
| `drawn_pose` | yes or no | a reference is a drawn skeleton as big as the picture (Flux 3 Klein needs to know) |

Output: `IMAGE`. Saving is left to a normal Save Image node, so the node also works in anybody's own workflow.

## What the app shows

The node knows nothing about characters or frames. Which knobs make sense is one table in the app:

| Knob | Character | Prop | Background | Frame |
|---|---|---|---|---|
| Model, size, seed, references | yes | yes | yes | yes |
| LoRAs: on or off, strength | yes | yes | yes | yes |
| ControlNet strength | turntable | | | yes |
| Lifelike | yes | yes | yes | |
| Single, Grid, Turntable | yes | yes | | |
| Face refining | yes | | | yes |
| Camera | yes | yes | yes | yes |
| Figures (ControlNet) | turntable | | | yes |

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
