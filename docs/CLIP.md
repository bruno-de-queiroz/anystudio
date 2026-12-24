# One node makes every clip

Previews, drafts and final clips are all made by one ComfyUI node, **AnyStudio Clip** (`AnyStudioClip`). It follows the same rules as the picture node, see PICTURE.md: steps in a fixed order, knobs that leave a step out, fixed ids inside, pictures as links, helper nodes hidden.

## The pipeline

1. **References**: pictures, sounds and earlier clips to follow.
2. **Film**: one run of the chosen model. Keyframes are pinned at their second, and finished parts are laid in where they belong. The model file (`fl2va` or `ref2va`) follows from what is given.
3. **Faces**: small faces are painted again from their reference, over the whole clip.

## Inputs

| Input | Type | Meaning |
|---|---|---|
| `model` | choice | MiniMax H3. More models can come later |
| `prompt` | text | |
| `seconds`, `width`, `height`, `seed` | number | |
| `quality` | draft, final | draft: the speed LoRA with 4 steps. final: all steps |
| `loras` | text (JSON) | as in the picture node: on or off, strength |
| `keyframes` | text (JSON) | the second of each `key` picture |
| `key1` ... `key16` | IMAGE, optional | |
| `image1` ... `image9` | IMAGE, optional | references |
| `sound1` ... `sound3` | AUDIO, optional | references |
| `video1` ... `video3` | VIDEO, optional | earlier clips to follow, with their seconds in `videos` |
| `part1` ... `part16` | VIDEO, optional | finished parts to lay in, with their second in `parts` |
| `faces`, `face1` ... `face6` | text (JSON), IMAGE | step 3, as in the picture node |

Outputs: `VIDEO`, and its `IMAGE` frames and `AUDIO` for other workflows. Saving is left to Save Video.

Joining the clips into the film stays outside: it cuts and mixes, and no model runs.

## What is shared with the picture node

The LoRA list, the faces setup, the checks of the JSON inputs and the model table are one piece of code for both nodes. In the app both use the same generate component: model, LoRAs, seed, size, faces, and the button.
