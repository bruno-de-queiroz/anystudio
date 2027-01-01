<div align="center">

<img src="docs/icon.png" width="96" alt="AnyStudio logo">

# AnyStudio

**Storyboard-first film making inside ComfyUI, with models on your own computer.**

[![Release build](https://github.com/bruno-de-queiroz/anystudio/actions/workflows/release.yml/badge.svg)](https://github.com/bruno-de-queiroz/anystudio/actions/workflows/release.yml)
[![Release](https://img.shields.io/github/v/release/bruno-de-queiroz/anystudio?color=f2ff59&labelColor=1b1d05)](https://github.com/bruno-de-queiroz/anystudio/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-f2ff59?labelColor=1b1d05)](LICENSE)
[![ComfyUI](https://img.shields.io/badge/ComfyUI-%E2%89%A5%200.49.3-f2ff59?labelColor=1b1d05)](#install)

[Install](#install) · [Models](#models) · [How it works](#how-it-works) · [Contributing](CONTRIBUTING.md)

</div>

Plan a film frame by frame inside ComfyUI, and render it with models on your own computer. Nothing is sent to a cloud service.

AnyStudio makes its clips with MiniMax H3. Support for other video models is planned.

![A film as a storyboard: two scenes with their frames, scripts and transitions](docs/storyboard.webp)

## What it does

- **Storyboard first.** Film, scenes, frames. Each frame has a picture, a script, an action, a length and its own references. Director, art, photography and sound notes pass down from the film to the scene to the frame.
- **A camera you can move in the picture you already have.** AnyStudio reads a frame's picture into a plain 3D scene: the people and their poses, the room, windows, doors, furniture, lens and camera. Move the camera, and the new picture is painted over exactly that view.
- **Transitions made by the video model.** Describe how one frame becomes the next, or use a hard cut. Between scenes: cut, dissolve, fade, wipe, or a move made by H3.
- **Pacing and speed as curves.** Shape one scene, or the whole film in one row.
- **Only what changed is rendered again.** Undo an edit and the earlier clip is found again.
- **Make your own references.** Describe a character, prop or scenario, or start from up to six pictures (the face from one, the jacket from another), and the picture model makes it.
- **References that stay in order.** Characters, places, props, light, styles and sounds in folders, with up to four views each.

| | |
|---|---|
| ![A frame's camera with the blocked 3D scene](docs/camera.webp) | ![A scene's pacing curve above its notes](docs/scene.webp) |
| **Panorama.** The picture as a 3D scene, with its people as figures. | **Scene.** Pacing above, assets and notes below. |
| ![The pacing of the whole film in one row](docs/film.webp) | ![AnyStudio filling the App view of ComfyUI](docs/comfyui.webp) |
| **Whole film.** Every scene's curve in one row. | **In ComfyUI.** It fills the App view. |

## How it compares

| | **AnyStudio** | [Film Auteur Studio](https://github.com/triXope/ComfyUI-triXope) | [AI Movie Studio 2](https://github.com/Heroesjouney/AIMovieStudiov2) | MiniMax H3 Director workflows ([1](https://github.com/seesee75-commits/ComfyUI-MiniMaxH3-Director), [2](https://github.com/AIMixer/ComfyUI_MiniMaxH3_Director)) | [Higgsfield Cinema Studio 2.0](https://higgsfield.ai/blog/cinema-studio-guide) |
|---|---|---|---|---|---|
| What it is | App in ComfyUI | App in ComfyUI | Own app that uses ComfyUI | Community nodes and workflows | Website |
| Makes video on your own PC | Yes | Yes | Yes, or in the cloud | Yes | No, cloud only |
| Storyboard of frames | Yes | Yes | Yes | Yes (1) | As a grid of pictures |
| Place the camera in 3D | Yes | Yes | Yes | – | Yes |
| 3D scene read from your picture | **Yes: people, room, lens** | – (built from the script) | – | – | Yes |
| Pacing | **Curves you draw, for a scene or the whole film** | – | – | Length of each shot | Length and speed ramp of each shot |
| Longest video | Whole film, from clips of up to 15 s | Whole film | Shots, for your editing program | Long videos in one run | 12 s, up to 6 shots |
| Writes or imports a script | No | Yes | Yes | With an optional AI (1) | – |
| Voices and dialogue | No voice tools | Yes | Yes | Yes, from sound files | Yes |
| Needs a strong graphics card | Yes | Yes | Not with cloud models | Yes | No |

– means we did not find it in the tool's public pages on 23 December 2026, not that it is certainly missing. We did not install the other tools for this. More tools and details: [docs/comparison.md](docs/comparison.md).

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
| moge_3_vitg_fp16 | geometry_estimation | 2.5 GB | [Comfy-Org/MoGe](https://huggingface.co/Comfy-Org/MoGe) |

At least one picture model. The app lists the ones that are installed:

| Picture model | Files | From |
|---|---|---|
| Qwen Image 2.1 | qwen_image_2.1_int8_convrot, p_q_image_2.1_5_steps_v0.1_comfyui_bf16 (lora), p_q_image_2.1_8_steps_v0.1_comfyui_bf16 (lora, for Lifelike), qwen_image_2.1_vae_bf16 | [Comfy-Org/Qwen-Image-2.1](https://huggingface.co/Comfy-Org/Qwen-Image-2.1) |
| Flux 3 Klein | flux3-image-klein-int8-convrot, qwen3vl_4b_bf16, flux2-vae, and Flux-3-Klein-turbo-pdd-4_8-steps-comfy with the [ComfyUI-Flux3-PDD](https://github.com/maxs-kan/ComfyUI-Flux3-PDD) nodes | [black-forest-labs](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy), [NoiseToNova](https://huggingface.co/NoiseToNova/Flux-3-Klein-turbo-pdd-4_8-steps) |
| P-Image (on MiniMax H3) | p-image-oss_lora_bf16, p-image-oss_text_encoder_int8_convrot, p-image-oss_vae_int8_convrot | [PrunaAI/P-Image-OSS-Comfy](https://huggingface.co/PrunaAI/P-Image-OSS-Comfy) |
| MiniMax H3 Image (frames and open places) | minimax_h3_image_pruned_int8_convrot, minimax_h3_image_vae_fp16, and the text encoder of MiniMax H3 from the table above | [Comfy-Org/MiniMax-H3-Image](https://huggingface.co/Comfy-Org/MiniMax-H3-Image) |

MiniMax H3 Image redraws the view of the panorama with all props and people in one go, so a place stays the same from frame to frame. When its files are there, new films paint every frame with it whose place has a panorama, and all other frames with Qwen Image 2.1. A model you choose yourself counts for the whole film. It takes 20 to 40 seconds a frame on an RTX 5090. Its licence does not cover the European Union, the United Kingdom, South Korea and the United States; there you need permission from MiniMax.

Closed rooms that are not a box, and boxes that are long for their height, are painted with Qwen Image 2.1 and need anystudio_flat_planes_qwen_image_2.1_bf16 (lora, 0.1 GB). It was trained for AnyStudio on top of Qwen Image 2.1; download it from [its release](https://github.com/bruno-de-queiroz/anystudio/releases/tag/flat-planes-1) and put it in `loras`. It is for non-commercial use only, under Qwen's research licence. Other boxes and open places work without it.

Open places (**Sphere**) are painted with MiniMax H3 Image, so they need its files from the table above, and minimax_h3_image_360_erp_outpaint_lora_v1 (lora, 0.2 GB, from [mickmumpitz](https://huggingface.co/mickmumpitz/MiniMax-H3-Image-360-ERP-LoRA)). The licence of MiniMax H3 Image counts for it too.

To put the props of a room exactly where its photo shows them, the app looks for their outlines with sam3.1_multiplex_fp16 (1.7 GB, in `checkpoints`, from [Comfy-Org/sam3.1](https://huggingface.co/Comfy-Org/sam3.1)). Without it large furniture still stands right, but small things and rugs can be off.

Rooms that are seen from more than one camera need Qwen-Image-2.1-Fun-Controlnet-Union (7.6 GB, in `model_patches`, from [alibaba-pai](https://huggingface.co/alibaba-pai/Qwen-Image-2.1-Fun-Controlnet-Union)).

The **AnyStudio Picture** node can also follow drawn poses in workflows of your own, with that file or, for P-Image, with minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot (4.5 GB, in `model_patches`) and minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16 (lora, also makes the drafts of clips fast), both from [Comfy-Org](https://huggingface.co/Comfy-Org/MiniMax-H3).

**Each model has its own licence, and some do not allow commercial use** (Qwen Image 2.1 has a research licence, for example). Read them before you publish or sell a film. AnyStudio is not made by or connected to MiniMax or the other model makers.

## Where are the nodes?

The graph shows one node, on purpose. AnyStudio builds a new workflow for every picture and clip and puts it in ComfyUI's normal queue. Every picture is painted by one node, **AnyStudio Picture**, which you can also use in your own workflows: it takes a text, reference pictures and knobs, and gives a picture (see [docs/PICTURE.md](docs/PICTURE.md)). Every clip is made by one node, **AnyStudio Clip**, with the same rules (see [docs/CLIP.md](docs/CLIP.md)). `example_workflows/` has the two steps of a frame as plain workflows with ComfyUI's own nodes: a place from another camera, and people in their pose. To see one of your own, drag a picture or clip from `output/storyboard/<film>/` onto the ComfyUI canvas: it opens as the workflow that made it. The finished film comes out of the AnyStudio node, so you can connect it to other nodes.

## How it works

- Films are saved in `input/storyboard/<film>/`: `project.json` plus a folder for each kind of asset.
- Finished films are saved in `output/storyboard/<film>/`.
- Pictures: your choice of Qwen Image 2.1 with the 5-step lora, Flux 3 Klein with the 8-step PDD lora (needs the ComfyUI-Flux3-PDD nodes), P-Image, a lora on MiniMax H3, or, for frames, MiniMax H3 Image. The app lists only the ones whose files are installed (`PICTURE` in `graphs.py`). Clips and sound: MiniMax H3. Reading a picture (Extract, and the camera's 3D scene): Qwen3-VL for names, SAM 3D Body for poses, MoGe 3 for the room and the lens. File names are at the top of `graphs.py`.
- New character, prop or scenario: in Assets, or under + in a frame. A character becomes a sheet with front, side and back. A prop is shown alone on a plain background. A scenario is the empty place in the film's format; started from a frame, it is that place without its people, and you can change its light or weather. The film's art notes set the style.
- Start from several pictures: choose up to six files or pictures of the film. The first is the main one. Under each, write what to take from it, such as "the jacket" or "the rowing boat". Left empty, a picture counts as one more view of the same thing.
- Click the picture of a frame to see it large. Scroll to zoom, drag to move, and switch between its versions at the same zoom to compare them.
- **One camera view.** A frame with a scenario uses that picture as its 3D scene: the app measures its depth once (about 30 seconds; its size comes from the depth, from doors, chairs and other things with a known height, and from a man who is painted into a copy that you never see), builds the surface of everything in it and puts a posed figure of every character on its floor. Drag the view to look around, hold **Shift** to slide, scroll to move closer: the camera of the frame stays where it is, and yellow lines show it. Press **Put here** when you like what you see, or **Back** to return. Take the tick from **Texture** to see the bare shape, like clay; nothing else changes. Tick **Sizes** to see how high people and things are in metres, and how big the room is. When that is wrong, press **Measure again**: the place gets a new size, and in all its frames everybody stays on their spot. A frame without a scenario has the same view in a plain room.
- **Poses in your own words.** Click somebody, or choose a name behind the button in the corner of the picture, and write the pose, for example "kneels on one knee and ties her shoe". Qwen draws it, the 3D body model reads the joints, and the figure takes the pose (about 5 seconds). Names from the list, such as Stand or Sit, work at once, and you can drag the yellow points: hands, elbows, feet, knees and hips. The point on the face turns the head. **Ctrl+Z** takes back every change to a figure, one step at a time. The figure stays human: an elbow or a knee that would bend the wrong way goes to the nearest place it can really reach. The view starts empty. The first picture of a frame gives everybody a place and a pose that fit the text; after that nobody moves by themselves, also when you change the text. The round arrow on the view works them out again.
- **Height** and **weight** are saved with the character or prop, and a prop has a **width** too, so they are the same in every frame. Set them when you make the sheet, later in the window of the asset, and the height also in the Panorama tab. The models are told all of them; the camera view uses the height.
- **Frames follow the figures.** People are painted into the place one after the other, the farthest first, about 15 seconds each. For each of them Qwen gets the part of the place around them, enlarged, the view of the character sheet that fits how they are turned, and their pose as drawn lines. A model also looks at the figure and writes the pose in one sentence, because lines alone sometimes make a sitting person stand. Props are painted before the people. The whole film, its pictures, assets and clips, shares one **Seed**, the number beside the picture model: the same scene gives the same picture again, and only what you change is different. When a hand or a pose is wrong, type another number, or switch the dice on: then every picture gets a new number, until you switch it off. A clip, a place or a panorama that you make again gets the next number, so the same tries give the same pictures. Somebody who is almost hidden behind another person is left out of the picture. If the camera moved, Qwen finishes the empty place first, once for each camera. In a frame without people that place is the picture; another seed paints another one. Whatever picture model is chosen, frames with people or props in a place need the files of Qwen Image 2.1.
- **Expressions have a strength.** Write how the face looks, for example "worried", and set the slider under it: 0 leaves the face as it is on the sheet, 1 is what the words alone do, and 8 is as strong as it gets. The person, the pose and the place stay the same.
- **Every character has a mannequin.** The first time a character is in a 3D view, SAM 3D Body measures the front and back views of the sheet, and the app makes a figure with the same proportions: long or short legs, a big head, broad shoulders. It is kept with that state of the character, and every frame uses it. A new sheet gets a new one. Tick **ControlNet** in the Panorama tab to see the lines.
- **Small faces are painted again** in clips, and in frames without a 3D place. In a wide picture a face is only a few dozen pixels, too few for any model. When the picture is made, Qwen3-VL finds everybody by name, SAM 3D Body says exactly where each head is, and Qwen paints each small face again on a big square, from the character's **Face close-ups** when there are some. Only the head goes back into the picture. That is about 4 seconds for each face, and a few more the first time. Faces that are big enough or turned away are left alone. Somebody who is out of focus stays out of focus. When two names end up on the same body, nothing is painted, because a wrong face is worse than an unclear one. Take the tick from **Enhance faces**, beside **Generate**, to make pictures without this; clips keep it. It needs the files of Qwen Image 2.1 and of Extract.
- **Try again.** When the app puts people in the wrong place, press the round arrow in the camera view: it finds other places and poses for everybody, or only for the person you clicked. **Try again** beside a pose in your own words draws that pose anew. When the camera has moved, the place as it was painted for that camera is shown under the view, and you can paint it again before you make the picture. **Undo** brings back what was there.
- **Pose and camera for characters.** When you make or edit a character sheet, or add a view, open **Panorama** above the picture. Drag the points of the figure or describe a pose, turn it, and move the camera as in a frame. The picture model gets the pose as a drawn skeleton, not in words. Qwen Image follows it best and keeps the face best; P-Image follows it too; Klein misses some views of a sheet. If you never open the camera, sheets are made as before.
- **Props of a scenario.** The page of a scenario lists the props that belong to it, for each of its states. The page has two tabs. **Views** has the pictures. **Extract props** under one of them finds the furniture and things in it; what you tick becomes a prop with its own sheet and stands exactly where that view shows it. Things from a picture you uploaded get a free spot, because its camera is not known. After the last of the new props has its sheet, the app takes all of them out of the pictures of the scenario and paints the panorama once, for the empty room. The room keeps its measured size, your pictures stay as they are, and the props stand in the empty room for every camera: move one or take it out, and nothing of it stays behind. This works for closed rooms, and a prop whose sheet or shape could not be made stays in the picture. In a scenario you made before, press **Extract props** once more; props you already placed stay where they are. **Panorama** shows the props in the 3D view of the scenario, exactly where the photo has them. There they stay in their places. While you add or edit a view you can drag one, turn it, lift it or take it out. **Generate** paints the view with the props where you put them, and only **Save view** stores their new places in the scenario and paints its panorama again; go back without saving, and the scenario stays as it is. In the main picture they are fixed, because that is where they were measured. A frame with this scenario has all its props, and lists them under **Props** with the ones you add there. Take one out, add it again or give it another state in that list, and move or turn it in the **Panorama** tab of the frame: only this frame changes. A prop that you add to a frame stands in the place too, on a free spot of the floor that its camera sees. For one that somebody holds or wears, press **Take out** in the **Panorama** tab: it stays in the list, where you can write how it is used. A frame that looks at such a prop from another side paints it from its sheet, because the photo shows one side only. For that the app measures the shape of the prop once, from the six views of its sheet (about 5 seconds), so that every camera sees it in the right perspective. Then it looks for the outline of each prop in the photo by its name, and turns, moves and stretches the shape until it covers that outline (about 30 seconds for a room). So give a prop a plain name for what it is, such as "wooden desk". A character sheet has **Extract props** too, for what somebody wears or carries.
- **A camera for scenarios.** When you make or edit a scenario, or add a view of it, open **Panorama** above its picture. In a closed room you stand inside: drag to look around, scroll to step forward or back, hold Shift to slide. **Left**, **Ahead**, **Right** and **Behind** turn the camera there in one click, seen from the picture of the scenario, and the numbers on the small panorama show where each of its views looks. A new view begins turned to the widest side that has no picture yet; **Reset** goes back to the main picture. **Generate** paints what you see there, and the text says what to add to it, for example a bunk bed and a locker. **Save view** measures the new picture and paints the panorama again from all pictures of the scenario, so that every other camera sees it too. Outdoors the camera moves as in a frame. There it works well up to about 40 degrees; further away the model invents what the picture never showed. For such a side, give it a photo taken from there. Under the camera view you choose the shape of the place: **Room** with its width, depth and height, or **Sphere** with its radius. A room starts as a box, and the small plan under the sizes shows it from above, with the cameras of your views. For any other shape drag a wall or a corner, or click a wall and type its length; **Add a step** makes a niche or the corner of an L. **Use these walls** paints the room with them. Or let the app look for the corners in your pictures: type the largest width, the largest depth and the height, save a view of every side, and press **Find the corners**. Then correct what is wrong. [Pitfalls and workarounds](#scenarios-pitfalls-and-workarounds) says what to do when a panorama fails. The sizes are measured from the photo; when you change one, or press **Measure again**, the panorama is painted again by itself.
- **Another frame as a reference.** Press + at **Frames** and choose a frame that has a picture. The new picture takes its light, colours and materials from it, not its camera or poses. MiniMax H3 gets the frame cut into samples, because it copies a whole picture; the other models get the whole frame.
- Descriptions: press the note on a reference in a frame and write how to use it there ("wears a blue raincoat"), or open the asset and write it once for all frames. The picture model and H3 both get it.
- Open an asset to see its facts, and the frames it is used in (click one to open it). **Name**, **Height**, **Description** and **How to use it** stand on the left and count for all of it. On the right are its **states**: how it is at one time, such as a character at home and in the rain, or a kitchen by day and by night. A state has its own views, a note, the **Wardrobe** of a character or the light of a place, and a look and size of its own if you like. The plus adds one, empty or as a copy; the first is the default. When an asset has several states, choose in the list of frames, or in the frame itself, which one a frame uses. Only that state is sent to the models.
- The fields of an asset are always open. **Save** keeps them. When the change makes the asset look different, the button says **Save and regenerate assets** and makes the views it counts for again (a picture you put in yourself stays). **Undo the last change** brings everything back. A new name goes everywhere the old one is used, and nothing has to be made again.
- When an asset has a new version that the picture of a frame does not show yet, it has an orange outline and an info sign in that frame.
- The bin on a version, of an asset or of the picture of a frame, deletes that one file. When it is the one in use, the version next to it takes over. The large picture of a frame shows the **References** each version was made from, and can also delete all its other versions at once.
- The bin at the top deletes an asset with all its views and versions, and takes it out of every frame. It asks first, because this can't be undone.
- **Edit**, under the views, changes the view that is open. A view has a **Label** and **What the view shows**. The page also has the picture model, the references (**Add reference** shows the pictures of the film, takes a file, or makes a new asset first), the **megapixels** (up to 4 with P-Image, up to 2 with the others; more is finer and slower) and the **seed**: the same number with the same text and pictures makes the same picture again. The seed of a finished picture is shown with its view, and in the large picture of a frame. A new first picture changes the whole film: every frame that uses it asks for a new one, and its previews and clips are taken away. The former versions stay under **Versions**, and you can go back to one at any time. **Edit** shows the references the version in use was made from.
- A new prop gets a **prop sheet**: the object from the front, side, back and top, and below that twice at an angle. For other forms instead, write them under **Forms it can take**, for example "open, closed". It is told the **Visual style** of the film. The camera view shows the side that faces the camera. A prop with white, cream or ivory in its name is painted on dark grey, because its outline is lost on light grey; so name a white shelf "white bookshelf". When props are extracted from a picture, the app checks each new sheet: if a view is missing or cut off, or the two views at an angle contradict each other, it makes the sheet again with the next seed, up to three times, and tells you when none was good. A sheet that you make yourself is yours to judge.
- Drag a line between two columns of the drawer to resize them, or double-click it for the usual sizes. The app remembers the widths.
- Assets are added in a frame. The drawers of a scene and the whole film list what their frames use. A new frame starts with the characters, scenario, light and style of the frame before it.
- When you leave a changed Director, Art, Photography or Sound note of the film or a scene, the app asks whether to make the pictures, previews and clips it was used for again. It doesn't ask when nothing was made with it.
- **Visual style.** Every picture of a character, scenario or prop is told the **Visual style** of the film (Whole film, Art). To let one keep its own look, open it and switch **Use Film Visual Style** off.
- References: a character, place or prop can hold up to four views in each state (open the asset, **Views**). **Add a view** opens the same page and paints another one after its own picture: choose a side, or describe the view in your own words. For other clothes, add a state. Above **Lifelike** you choose what is made: a **Single** picture, a **Turntable** with six views of the whole body, or a **Grid** with eight portraits. Turntable is chosen at first, also for a new character, who can be Single instead. **All angles** and **Face close-ups** choose the last two for you. The camera moves to the right place, and a pose you have set stays. **Lifelike** gives people loose hairs, pores and small marks, and props scratches, worn edges and dust. In a drawn, painted or 3D film the same marks are rendered in that style. A prop that is described as brand new stays clean. It needs Qwen with its 8 step LoRA. A photograph gives the most natural face: face close-ups start from the one the character was made from. You can also use a picture you have. In the camera view a prop then shows the side that faces the camera. Each clip sends H3 one numbered grid per character with several views, and one for the place and its props, so they use fewer of its nine picture slots. `sheet.py` draws them into the film's `grids` folder; **What H3 receives** shows them. Styles and light are sent apart.
- Pictures get those views in the way each model handles best: Qwen the one view that fits the camera, Klein every view as its own picture, P-Image a grid per character with place and props apart. When a picture is painted over the blocks, every model gets the one fitting view.
- **Keep camera and blocks**, beside the picture model: on, a new picture is painted over the blocked view and the 3D scene stays as it is, so another model can be tried on the same shot. Off, the model frames the shot from the text and the scene is then read from the new picture.
- The 3D scene is plain blocks: grey room, framed panes for windows, dark panels for doors, beige boxes for furniture, one quiet shade per person with a light front and a dark back. The picture model gets exactly that view, without any colours from the old picture. Scenes read before this have no windows, doors or furniture until you press Extract again.
- Choose an image or upload one for a frame, and its camera and figures follow the picture, also inside a scenario with a 3D shape. Each version keeps its own. Extract assets lists who and what is in the picture, with the state each character is in. When you use what it found, every new prop gets its prop sheet at once, made from the piece of the picture it was in, and in a frame with a 3D place each prop stands in the camera view exactly where the picture shows it, on the floor, on a table or hanging. A prop without a height gets the one that was measured. It faces the camera; turn it when the picture shows it from another side.
- Clip tab, Continue in a new frame: rebuilds the clip's last picture and shows it to you first. Accept it, try again (also with another model), or cancel. Accepted, it ends this frame and starts a new one. Change does the same later for a picture two frames already share. The two are joined by a transition, "Continues without a cut", unless together they are longer than 15 seconds.
- From one scene to the next: hard cut, dissolve, fade through black or white, or wipe. These are made when the film is joined, so nothing is rendered again. "Made by H3" makes one clip of both sides instead (15 s at most).
- Delete a film with the bin beside it in the Films window (click the film's name). After you confirm, everything of that film is gone for good: its storyboard, all its assets, pictures and clips, and its finished films in `output/storyboard/<film>/`. Other films are not touched.
- Delete a scene with the bin in its drawer. After you confirm, its frames, clips and previews are gone for good; assets and frame pictures stay. A film keeps at least one scene.
- The Whole film drawer shows every scene's flow in one row. It can be edited there too.
- Flow of a scene (top of its drawer): the Pacing curve shares the scene's length out among its frames, which changes the clips to render. The Speed curve plays finished clips faster or slower (¼× to 4×, sound keeps its pitch) and only joins the film again. Click the line to add a point, click (or right-click) a point to remove it, drag points and handles (Alt moves one handle alone). Keyboard: arrows move, Enter adds, Delete removes.
- A transition ends the frame before on the next frame's picture, so its preview goes out of date and the new one shows the transition too.
- **A still camera stays still.** When the camera movement says that there is none ("No camera movement", "Static", "Locked"), H3 is told that the camera stands on a tripod. It is also told exactly who is in the clip, each of them once, so nobody is doubled and no stranger walks in, unless your text brings in other people.
- **Small faces in clips are painted again too.** Qwen3-VL names the people about twice a second, SAM 3D Body follows their heads between those moments and across cuts, and H3 paints a square around each small head again in 4 steps, with the face close-ups beside it. The pose, the light and the focus stay; only the head goes back into the clip. For a clip of 3 seconds that is about 10 seconds to find everybody and 8 more for each face. Heads that are big enough, turned away or out of the picture are left alone. It needs the files of Extract and the 4-step lora of H3.
- **Drafts are as big as the final clip**, and MiniMax H3 makes them in 4 steps instead of 20, with the 4-step lora from the table (about 40 seconds for 3 seconds of film on an RTX 5090). Drafts used to be small, and people melted together in them. Without the lora a draft takes all 20 steps.
- The film clip of joined frames follows their previews. In Draft the previews themselves are pinned into it, picture and sound, so it shows what you saw. In Final up to three of them, 2 seconds or longer, go to H3 as reference videos: sharp, but the timing can shift and the end can drift. Run first remakes previews that went out of date. Joined frames never previewed are made from pictures and text alone.
- For developers: `web/` holds only the launcher, because ComfyUI loads every script in it. The app is in `app/`, built from the TypeScript in `ui/`. `pipeline.py` builds the inside of the picture node, `graphs.py` builds the other workflows and names the model files, `look.py` turns what the models saw into a 3D scene, `film.py` joins the clips.

## Scenarios: pitfalls and workarounds

The panorama of a scenario is a guide, not a finished picture. It says where walls, windows and furniture are, so that every camera of the film sees the same place. Small faults in its colours or light rarely matter; a wall, door or window in the wrong place does. In general: get the size and the shape right first, then add views, then make frames.

| What goes wrong | Why | What helps |
|---|---|---|
| The room is too big or too small, or people have the wrong height in it | The size is measured from one picture | Type the width, depth and height you know, or press **Measure again**. Tick **Sizes** to check |
| A door, window or cabinet is invented, or missing | No picture shows that wall, or only at a slant | Add a view that looks straight at that wall and press **Save view**. One view for each side is best |
| A new view has a mistake, and now the panorama has it too | The panorama is painted from all saved views. Where two show a wall about equally well, the earlier one counts | Look at a view before you save it. Delete the bad one, make it again with another seed or clearer words, and press **Paint again** |
| **Find the corners** puts walls in the wrong place | It knows only what the pictures show. In our test rooms it was mostly 5 to 40 cm off, in a real flat with many corners more; narrow steps and slanted walls are the hardest | Set the corners on the plan yourself: drag them, or type the length of each wall. With the right corners most other faults go away too |
| A doorway in a long, narrow hallway disappears | Every picture sees that wall only at a sharp angle | Add a view from inside the hallway that faces the doorway. This is still a weak spot |
| In a room that is not a box, a new view loses a window or paints cabinets like the wall | Bright glass can be measured as a flat wall, and the app does not know yet that a corner hides what is behind it | Name the window and the furniture in the text of the view, or use a picture of your own for that side |
| Furniture is painted on the walls or the floor, or stands there twice | It is still in the pictures the panorama is made from | Press **Extract props** and make their sheets: then the panorama shows the empty room, and the props stand in it as things of their own |
| Small pictures on a wall go missing in a wide frame | They are only a few pixels there | Move the camera closer, or extract them as props |
| A frame shows the place in a wrong or pale way | Some seeds fail, mostly at windows, doors and thin furniture | Press **Regenerate place**, or type another seed |
| **Sphere** invents furniture in a room | It has no walls and corners to hold on to | Use **Room** for everything with walls, and **Sphere** only for open places |
| Outdoors, the other side looks made up | One picture shows only one direction | Add a view of that side and describe it in words, or give it a photo that was taken from there |

Rooms that are not a box need one more model file (see [Models](#models)). Without it, keep the room a box: set the plan to the largest width and depth.

The same place can still look a little different from frame to frame, mostly in small things, materials and light. That is what we work on next. Until then, use **Another frame as a reference** (+ at **Frames**) to carry light, colours and materials over.

## Tests

The tests need no models and no graphics card: a small stand-in for ComfyUI makes flat pictures and clips. The app is also tested in a real browser, so Google Chrome or Microsoft Edge must be installed. Use a separate Python environment, not ComfyUI's own:

```
pip install -r tests/requirements.txt
python -m pytest tests --cov --cov-config=tests/coverage.ini
```

GitHub runs them for every pull request, and before every release. A push to `main` makes the next version by itself, from the commit messages: `fix: ...` makes 0.1.0 into 0.1.1, `feat: ...` into 0.2.0. No version is made unless the app's code changed. Whether pictures and films look good is still for people to judge.

## Not in this version

Writing a script for you, voices and lip sync, a sound editor, upscaling, export to editing programs, and video models other than MiniMax H3.

## Licence

AnyStudio is released under the [MIT licence](LICENSE). The fonts in `app/fonts` are Inter and Commit Mono, with their licences beside them.
