# One node makes every picture

Characters, props, backgrounds, their views and frames are all painted by one ComfyUI node, **AnyStudio Picture** (`AnyStudioPicture`). It builds its own sub-graph from the model and the knobs. There is no other way to make a picture: no second route, no special graph for frames.

## The pipeline

Always the same steps in the same order. A knob that is off leaves its step out, and nothing else changes.

1. **References**: the pictures, in the order in which the prompt names them (`<image1>`, `<image2>`).
2. **Paint**: one pass of the chosen model.
   - `poses` given: the ControlNet of that model follows them. A pose is never told in words.
   - `place` and `spots` given: the place stays, and only the white parts of `spots` are new.
   - `view` given: `place` is painted from the camera of `view`.
3. **Lifelike**: real skin, cloth and surfaces, nothing moves.
4. **Faces**: each small face is painted again from its reference.

Nothing is cut out, laid in or stitched. Only step 4 puts something back: the face it has painted.

## Inputs

| Input | Type | Meaning |
|---|---|---|
| `model` | choice | Qwen Image 2.1, Flux 3 Klein, P-Image |
| `prompt` | text | what to paint |
| `width`, `height`, `seed` | number | |
| `image1` ... `image10` | IMAGE, optional | references |
| `poses` | IMAGE, optional | skeletons, for the ControlNet |
| `place`, `spots` | IMAGE, optional | the finished place, and where something new belongs |
| `view` | IMAGE, optional | the place from the wanted camera, with holes |
| `layout` | single, grid, turntable | how the subject is shown |
| `lifelike` | off, people, object, place | step 3, and what it looks after |
| `faces` | text (JSON) | step 4: who, and which `face` picture shows them |
| `face1` ... `face6` | IMAGE, optional | the references of the faces |

Output: `IMAGE`. Saving is left to a normal Save Image node, so the node also works in anybody's own workflow.

## What the app shows

The node knows nothing about characters or frames. Which knobs make sense is one table in the app:

| Knob | Character | Prop | Background | Frame |
|---|---|---|---|---|
| Model, size, seed, references | yes | yes | yes | yes |
| Lifelike | yes | yes | yes | |
| Single, Grid, Turntable | yes | yes | | |
| Face refining | yes | | | yes |
| Camera | yes | yes | yes | yes |
| Figures (ControlNet) | turntable | | | yes |

## Models

One function for each model, with the same signature. It says what the model can do (`poses`, `place`, `view`), and the app greys out what it can't. A new model is one new function and one line in the table.

## Rules for the sub-graph

- Ids inside the node are fixed. ComfyUI then keeps the loaded models when only the seed or the prompt changes.
- Pictures go in as links, not as data, for the same reason.
- A missing optional file (the ControlNet, a LoRA) leaves its part out and never stops the picture. A missing model says which file it needs.
