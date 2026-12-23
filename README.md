<img src="docs/icon.png" width="96" alt="AnyStudio logo">

# AnyStudio

Plan a film frame by frame inside ComfyUI, and render it with models on your own computer. Nothing is sent to a cloud service.

Version 0.1.0 makes its clips with MiniMax H3. Support for other video models is planned.

![A film as a storyboard: two scenes with their frames, scripts and transitions](docs/storyboard.webp)

## What it does

- **Storyboard first.** Film, scenes, frames. Each frame has a picture, a script, an action, a length and its own references. Director, art, photography and sound notes pass down from the film to the scene to the frame.
- **A camera you can move in the picture you already have.** AnyStudio reads a frame's picture into a plain 3D scene: the people and their poses, the room, windows, doors, furniture, lens and camera. Move the camera, and the new picture is painted over exactly that view.
- **A floor plan with every camera of the scene.** Use your own top-view drawing and place it under the cameras.
- **Transitions made by the video model.** Describe how one frame becomes the next, or use a hard cut. Between scenes: cut, dissolve, fade, wipe, or a move made by H3.
- **Pacing and speed as curves.** Shape one scene, or the whole film in one row.
- **Only what changed is rendered again.** Undo an edit and the earlier clip is found again.
- **References that stay in order.** Characters, places, props, light, styles and sounds in folders, with up to four views each.

| | |
|---|---|
| ![A frame's camera with the blocked 3D scene and small floor plan](docs/camera.webp) | ![A scene's pacing curve above its floor plan](docs/scene.webp) |
| **Camera.** The picture as a 3D scene, with the scene's map. | **Scene.** Pacing above, floor plan and cameras below. |
| ![The pacing of the whole film in one row](docs/film.webp) | ![AnyStudio filling the App view of ComfyUI](docs/comfyui.webp) |
| **Whole film.** Every scene's curve in one row. | **In ComfyUI.** It fills the App view. |

How it compares with similar tools: [docs/comparison.md](docs/comparison.md).

## Install

1. In `ComfyUI/custom_nodes`, run `git clone https://github.com/bruno-de-queiroz/anystudio comfyui-anystudio`.
2. Download the models below and restart ComfyUI. There are no Python packages to install.
3. Open **Templates**, choose **AnyStudio**, or press the **AnyStudio** button in the top bar.

Tested with ComfyUI 0.49.3 on Windows with an RTX 5090 (32 GB). Smaller cards have not been tested. If a clip suddenly takes many times longer, graphics memory is full: start ComfyUI with a higher `--reserve-vram`.

## Models

Always needed:

| File | Folder in `models` | Size | From |
|---|---|---|---|
| minimax_h3_fl2va_pruned_int8_convrot | diffusion_models | 21.0 GB | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3) |
| minimax_h3_ref2va_pruned_int8_convrot | diffusion_models | 21.0 GB | same |
| qwen3vl_32b_minimax_h3_nvfp4_awq | text_encoders | 15.7 GB | same |
| minimax_h3_video_vae_int8_convrot | vae | 2.8 GB | same |
| minimax_h3_audio_vae_fp32 | vae | 0.6 GB | same |
| qwen3vl_8b_int8_convrot (reads pictures) | text_encoders | 9.4 GB | [Comfy-Org/Qwen-Image-2.1](https://huggingface.co/Comfy-Org/Qwen-Image-2.1) |
| sam_3d_body_dinov3_int8_convrot | detection | 2.0 GB | [Comfy-Org/sam-3d-body](https://huggingface.co/Comfy-Org/sam-3d-body) |
| moge_2_vitl_normal_fp16 | geometry_estimation | 0.7 GB | [Comfy-Org/MoGe](https://huggingface.co/Comfy-Org/MoGe) |

At least one picture model. The app lists the ones that are installed:

| Picture model | Files | From |
|---|---|---|
| Qwen Image 2.1 | qwen_image_2.1_int8_convrot, p_q_image_2.1_5_steps_v0.1_comfyui_bf16 (lora), qwen_image_2.1_vae_bf16 | [Comfy-Org/Qwen-Image-2.1](https://huggingface.co/Comfy-Org/Qwen-Image-2.1) |
| Flux 3 Klein | flux3-image-klein-int8-convrot, qwen3vl_4b_bf16, flux2-vae, and Flux-3-Klein-turbo-pdd-4_8-steps-comfy with the [ComfyUI-Flux3-PDD](https://github.com/maxs-kan/ComfyUI-Flux3-PDD) nodes | [black-forest-labs](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy), [NoiseToNova](https://huggingface.co/NoiseToNova/Flux-3-Klein-turbo-pdd-4_8-steps) |
| P-Image (on MiniMax H3) | p-image-oss_lora_bf16, p-image-oss_text_encoder_int8_convrot, p-image-oss_vae_int8_convrot | [PrunaAI/P-Image-OSS-Comfy](https://huggingface.co/PrunaAI/P-Image-OSS-Comfy) |

**Each model has its own licence, and some do not allow commercial use** (Qwen Image 2.1 has a research licence, for example). Read them before you publish or sell a film. AnyStudio is not made by or connected to MiniMax or the other model makers.

## Where are the nodes?

The graph shows one node, on purpose. AnyStudio builds a new workflow for every picture and clip and puts it in ComfyUI's normal queue. To see one, drag a picture or clip from `output/storyboard/<film>/` onto the ComfyUI canvas: it opens as the full graph that made it. The finished film comes out of the AnyStudio node, so you can connect it to other nodes.

## How it works

- Films are saved in `input/storyboard/<film>/`: `project.json` plus a folder for each kind of asset.
- Finished films are saved in `output/storyboard/<film>/`.
- Pictures: your choice of Qwen Image 2.1 with the 5-step lora, Flux 3 Klein with the 8-step PDD lora (needs the ComfyUI-Flux3-PDD nodes), or P-Image, a lora on MiniMax H3. The app lists only the ones whose files are installed (`PICTURE` in `graphs.py`). Clips and sound: MiniMax H3. Reading a picture (Extract, and the camera's 3D scene): Qwen3-VL for names, SAM 3D Body for poses, MoGe 2 for the room and the lens. File names are at the top of `graphs.py`.
- References: a character, place or prop can hold up to four views (open the asset, **Views**). Each clip sends H3 one numbered grid per character with several views, and one for the place and its props, so they use fewer of its nine picture slots. `sheet.py` draws them into the film's `grids` folder; **What H3 receives** shows them. Styles and light are sent apart.
- Pictures get those views in the way each model handles best: Qwen the one view that fits the camera, Klein every view as its own picture, P-Image a grid per character with place and props apart. When a picture is painted over the blocks, every model gets the one fitting view.
- **Keep camera and blocks**, beside the picture model: on, a new picture is painted over the blocked view and the 3D scene stays as it is, so another model can be tried on the same shot. Off, the model frames the shot from the text and the scene is then read from the new picture.
- The 3D scene is plain blocks: grey room, framed panes for windows, dark panels for doors, beige boxes for furniture, one quiet shade per person with a light front and a dark back. The picture model gets exactly that view, without any colours from the old picture. Scenes read before this have no windows, doors or furniture until you press Extract again.
- Small map: a frame whose scene was read from its picture shows that scene from above. The scene's floor plan places such a camera by matching the bright window it saw to the window of the set; without a visible window it stays centred on the person.
- Clip tab, Continue in a new frame: rebuilds the clip's last picture and shows it to you first. Accept it, try again (also with another model), or cancel. Accepted, it ends this frame and starts a new one. Change does the same later for a picture two frames already share. The two are joined by a transition, "Continues without a cut", unless together they are longer than 15 seconds.
- From one scene to the next: hard cut, dissolve, fade through black or white, or wipe. These are made when the film is joined, so nothing is rendered again. "Made by H3" makes one clip of both sides instead (15 s at most).
- Floor plan: use your own top view in the scene's drawer ("Use my own floor plan"), then drag, resize and turn it until it fits the cameras. Scenes in the same place share it, and the frames' small camera maps show it. It is for you only and never sent to a model.
- Delete a scene with the bin in its drawer. After you confirm, its frames, clips and previews are gone for good; assets and frame pictures stay. A film keeps at least one scene.
- The Whole film drawer shows every scene's flow in one row. It can be edited there too.
- Flow of a scene (top of its drawer): the Pacing curve shares the scene's length out among its frames, which changes the clips to render. The Speed curve plays finished clips faster or slower (¼× to 4×, sound keeps its pitch) and only joins the film again. Click the line to add a point, click (or right-click) a point to remove it, drag points and handles (Alt moves one handle alone). Keyboard: arrows move, Enter adds, Delete removes.
- A transition ends the frame before on the next frame's picture, so its preview goes out of date and the new one shows the transition too.
- The film clip of joined frames follows their previews. In Draft the previews themselves are pinned into it, picture and sound, so it shows what you saw. In Final up to three of them, 2 seconds or longer, go to H3 as reference videos: sharp, but the timing can shift and the end can drift. Run first remakes previews that went out of date. Joined frames never previewed are made from pictures and text alone.
- For developers: `web/` holds only the launcher, because ComfyUI loads every script in it. The app is in `app/`. `graphs.py` builds the workflows and names the model files, `look.py` turns what the models saw into a 3D scene, `film.py` joins the clips.

## Not in this version

Writing a script for you, voices and lip sync, a sound editor, upscaling, export to editing programs, and video models other than MiniMax H3.

## Licence

AnyStudio is released under the [MIT licence](LICENSE). The fonts in `app/fonts` are Inter and Commit Mono, with their licences beside them.
