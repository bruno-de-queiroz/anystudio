# Changelog

# [0.10.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.9.0...v0.10.0) (2027-01-02)

### Bug Fixes

* a frame says which hand holds a thing, also when it was set down just before it ([290610e](https://github.com/bruno-de-queiroz/anystudio/commit/290610eac0bc7af691ae0f19b3bd3c12ad529d27))
* a long room is painted with every wall in its right size ([b2feec1](https://github.com/bruno-de-queiroz/anystudio/commit/b2feec1abb0cff968cc7d7f85357666d0ed53300))
* a narrow open place goes on past the camera ([5bc7247](https://github.com/bruno-de-queiroz/anystudio/commit/5bc7247c7468327bafc2b2ab09be2bbfaff0f88e))
* a thing stands on top of what carries it, and its picture is not on the other one's sheet ([d875081](https://github.com/bruno-de-queiroz/anystudio/commit/d875081e57fce9f9e8a7e5d4b18b938f8c210325))
* frames keep the colour of the walls, closed doors and small props ([ff91298](https://github.com/bruno-de-queiroz/anystudio/commit/ff91298a9b98c7f8f2fb4e85b47e06c09aa0755b))

### Features

* a frame of an open place gets a plan too, and names what stands there ([0c272dc](https://github.com/bruno-de-queiroz/anystudio/commit/0c272dc3ee05edfe5d347150a805c636bb6cd8c0))
* an open place is painted as one 360° picture by MiniMax H3 Image ([3893e0e](https://github.com/bruno-de-queiroz/anystudio/commit/3893e0e635b5f672adb33123896760ac008f4c01))

# [0.9.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.8.0...v0.9.0) (2027-01-01)

### Bug Fixes

* a prop behind a wall of a room that is not a box is not seen through it ([3bd05f2](https://github.com/bruno-de-queiroz/anystudio/commit/3bd05f2e085ef26924689489dea8b60c81e37592))
* the shape of a prop knows its back from its side, and leaves out a corner that the sheet shows mirrored ([2fd386e](https://github.com/bruno-de-queiroz/anystudio/commit/2fd386e2a5efa00fdcc276cbd83702572c3829f3))

### Features

* a frame gets a plan of its room, and takes the materials from the photo ([85d7fd8](https://github.com/bruno-de-queiroz/anystudio/commit/85d7fd8d1627141326ee3a65339940a581bae266))
* a frame gets its props up close, and a view with clean edges ([62037b4](https://github.com/bruno-de-queiroz/anystudio/commit/62037b4606ec3ca0dd61744ec674d97547896ebd))
* a frame paints walls, floor and ceiling finely, from their materials and the photo ([973f576](https://github.com/bruno-de-queiroz/anystudio/commit/973f576da8e398911ea3f391e30c0aa29f3e656e))
* a weak prop sheet is noticed and made again ([08afc1a](https://github.com/bruno-de-queiroz/anystudio/commit/08afc1ae70d599f0cc7cd21d20d8089cebc36d4c))
* MiniMax H3 Image is the usual model of a frame with a panorama, and props are drawn whole ([39965b9](https://github.com/bruno-de-queiroz/anystudio/commit/39965b9e961cd706c708ceb2e3b3232651b8185d))
* MiniMax H3 Image paints a frame from the view of the panorama in one go ([c6c0a2e](https://github.com/bruno-de-queiroz/anystudio/commit/c6c0a2e7b6ad00124afa2a36ccef3b719d60e9fc))
* the props of a scenario stand where the outlines in its photo show them ([c698741](https://github.com/bruno-de-queiroz/anystudio/commit/c698741d815e380d4b7d4beea49c051021d3ac81))

# [0.8.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.7.0...v0.8.0) (2026-12-29)

### Bug Fixes

* a ceiling seen only near the walls keeps its colour and its beams ([67cc925](https://github.com/bruno-de-queiroz/anystudio/commit/67cc925bab47ad8576f74e46299d0b4d1853a479))
* every wall of a room with any walls is cut at its own edges ([00260c5](https://github.com/bruno-de-queiroz/anystudio/commit/00260c582281f5249e4d7fe400a13afa794de553))
* every wall of a room with any walls is one flat print ([1d21215](https://github.com/bruno-de-queiroz/anystudio/commit/1d212157fed5b49c39b24954f77026f7c83c6f1c))
* the floor of a room with a narrow hallway fits its walls ([9ca8f7f](https://github.com/bruno-de-queiroz/anystudio/commit/9ca8f7ff90e886291e8b0068052f161fbf601a9e))
* the light, the notes and the reference frames of a frame reach its picture ([711e6a3](https://github.com/bruno-de-queiroz/anystudio/commit/711e6a35aaa7d9be347707a9b445d3cac545a822))

### Features

* a LoRA of our own paints a room with any walls as flat prints ([96a52ad](https://github.com/bruno-de-queiroz/anystudio/commit/96a52adaaf46f0f5e58d8322421f48cf629a3b5f))
* a scenario can be a closed room with any walls ([6d89b10](https://github.com/bruno-de-queiroz/anystudio/commit/6d89b109b5094330c7919417173fbf3a0d9f02e6))
* a scenario is a room or a sphere, and a room starts as a box ([2344ea3](https://github.com/bruno-de-queiroz/anystudio/commit/2344ea3a11b0562456659b20301d566b7302decd))
* the walls of a room can be set on a small plan ([3eb5492](https://github.com/bruno-de-queiroz/anystudio/commit/3eb54923ae44b49efebc2cf697983807f9f7e2dc))

# [0.7.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.6.0...v0.7.0) (2026-12-27)

### Bug Fixes

* no faint box in the sky around the people of a frame ([4ac8dfd](https://github.com/bruno-de-queiroz/anystudio/commit/4ac8dfd9ba893e82f99421b464630c8574ec3d6e))
* the button that deletes an asset is no longer where Save view was a moment before ([77897cc](https://github.com/bruno-de-queiroz/anystudio/commit/77897cc6224a8ac504b4557b830339c9ca9bb209))

### Features

* a frame lists the props of its scenario, and each can be taken out, added again or have another state in that frame only ([69cb562](https://github.com/bruno-de-queiroz/anystudio/commit/69cb562daa029bc725eb8feab38d2ad24758ca84))
* a new view of a scenario begins turned to the side that no picture shows yet ([56e8632](https://github.com/bruno-de-queiroz/anystudio/commit/56e8632d489fd718cb685059b545d2cf1354df80))
* a prop that a frame adds stands in its place and can be moved there, and the props of a frame have small pictures ([5f6cccb](https://github.com/bruno-de-queiroz/anystudio/commit/5f6cccb2f16704e7ffb1ff8f3cb53f80492acdc4))
* an open place has a 360° panorama of flat pieces, and a new side of it is what the words say ([27a9a9d](https://github.com/bruno-de-queiroz/anystudio/commit/27a9a9d8d8f0c2a8e1f40de8c69bbfc40339fdff))
* the camera of a scenario turns left, right and behind in one click, and its panorama shows where every view looks ([cbe800a](https://github.com/bruno-de-queiroz/anystudio/commit/cbe800aad7e9301a5ab1a047b1d4f44022c0f98e))
* the panorama of a scenario is painted by itself after it was measured again ([b06bf7c](https://github.com/bruno-de-queiroz/anystudio/commit/b06bf7c918bda8e8ddf77ec09bc443a8e9229616))
* the progress bar counts every part of measuring, and the first panorama is painted over the picture of its place ([85cd322](https://github.com/bruno-de-queiroz/anystudio/commit/85cd322c3dd1b5fd0d7d276cc380ebfd3ca4b7e1))
* the Unwrap and Wrap nodes make a 360° panorama of an open place ([bc3f547](https://github.com/bruno-de-queiroz/anystudio/commit/bc3f54789cd49535f0fd47c4479efec65aad881d))

### Performance Improvements

* a finished job is noticed at once ([18ba768](https://github.com/bruno-de-queiroz/anystudio/commit/18ba768bde782c4274839611f26c0ff1ad02e225))
* a frame without people is its place, painted once ([af15948](https://github.com/bruno-de-queiroz/anystudio/commit/af159481e9620ed9d7498ebc54d406a7f2b764ff))
* a quicker attention, and the last steps of a place without the ControlNet ([5dcac8e](https://github.com/bruno-de-queiroz/anystudio/commit/5dcac8e03a5730a58343567d9d17f204d7cc0ed6))
* Qwen reads the pictures once, without the negative text that nothing uses ([ecb2715](https://github.com/bruno-de-queiroz/anystudio/commit/ecb27154aed53ff8c9d9ef41fb275505cb156d44))
* the models of one picture are still there for the next ([05d7173](https://github.com/bruno-de-queiroz/anystudio/commit/05d71737e909e824779c6350f30088b1eedf683d))
* the people of a frame are drawn while its place is painted ([b227350](https://github.com/bruno-de-queiroz/anystudio/commit/b22735035429387256d723d16e06d7e5c0d4ffd9))

# [0.6.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.5.0...v0.6.0) (2026-12-27)

### Bug Fixes

* a herringbone floor stays one from every camera ([0c12996](https://github.com/bruno-de-queiroz/anystudio/commit/0c1299636191639c45e9421d9c454b141471f88a))
* a place or a panorama that is painted again gets the next seed, not a random one ([113b485](https://github.com/bruno-de-queiroz/anystudio/commit/113b48555151e3f34ca97d3cb054e4c43186c435))
* a prop that is moved while a view is edited changes the scenario only when the view is saved ([1eb3a8a](https://github.com/bruno-de-queiroz/anystudio/commit/1eb3a8a3d820b006a08d4eaa3a21e3d16a8f9ba3))
* a room with a view through its window is measured to its wall ([ca836ec](https://github.com/bruno-de-queiroz/anystudio/commit/ca836ec52335aba5cd6cb5b9d96a0c9e9331e176))
* an asset that was opened from another one has a way back, and the camera panel stays in view ([6988a28](https://github.com/bruno-de-queiroz/anystudio/commit/6988a28f8fb1bed44721ee63befee73bfef8be53))
* the camera view has the shape of the film from its first moment, so the turntable in its corner does not jump ([67cd0cd](https://github.com/bruno-de-queiroz/anystudio/commit/67cd0cd9233695e494f44b580ff8d878b56655bc))
* the view of an emptied room shows its panorama and its props, without the torn surface of the photo ([c0f1c19](https://github.com/bruno-de-queiroz/anystudio/commit/c0f1c19ffd0bbd9d7bc3599e305d864eeb942e58))
* windows and small props stay in a frame from another camera, also in a drawn style ([4f76e33](https://github.com/bruno-de-queiroz/anystudio/commit/4f76e33db7763d81c603502a55cb11312cafc2fc))

### Features

* rooms have a flat panorama, and their props stand exactly where the photo shows them ([688cc8d](https://github.com/bruno-de-queiroz/anystudio/commit/688cc8db5bceaf368179175e5e57524eb6f875e0))

# [0.5.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.4.0...v0.5.0) (2026-12-26)

### Bug Fixes

* a camera turned left has a direction in the text, and a scene's set comes first ([ec912ca](https://github.com/bruno-de-queiroz/anystudio/commit/ec912caa99075d6994aeaa2ffe72a8641208c996))
* a clip takes 16 keyframes and laid-in parts ([2797d68](https://github.com/bruno-de-queiroz/anystudio/commit/2797d686c4339bf86108de110e9240b5c2cb023f))
* a first picture places everybody, and new frames never reuse a number ([9494994](https://github.com/bruno-de-queiroz/anystudio/commit/9494994763a440a3c2a674186e5f7751c84c0d43))
* a frame offers the picture models as before, and only a note is yellow ([f66ccb4](https://github.com/bruno-de-queiroz/anystudio/commit/f66ccb40faf6151b71187a52021a664db0eb9ef0))
* a frame opens again after its drawer was closed ([827495f](https://github.com/bruno-de-queiroz/anystudio/commit/827495fbeed51735385588a105d047b7f203602e))
* a frame that goes on from a clip keeps its camera and people, and nobody is placed right behind somebody else ([9da907f](https://github.com/bruno-de-queiroz/anystudio/commit/9da907f410436763833a25213e4339629dcc0a9f))
* a new asset keeps its fields, and the pictures of assets have a size of their own ([9ed87ba](https://github.com/bruno-de-queiroz/anystudio/commit/9ed87ba0345d59320174443d11838a849d9ab2a8))
* a new picture never gets the name of a deleted one, so an open page shows the new one ([d2b9ea8](https://github.com/bruno-de-queiroz/anystudio/commit/d2b9ea8464713de3d8d8ab2c94d2db9637e4c5fa))
* a new view has the time and weather of its scenario outside its windows, and no lamp is added ([d5ba558](https://github.com/bruno-de-queiroz/anystudio/commit/d5ba558f6ba18acdaf82e24b9b2cdaa5b5edc3b2))
* a new view is not lost when two windows have the same film open, and Save is always there ([f436deb](https://github.com/bruno-de-queiroz/anystudio/commit/f436debf5fcf99bea04ae24a34aa2774574c0d13))
* a picture can be made without a description ([c10389d](https://github.com/bruno-de-queiroz/anystudio/commit/c10389d38cf805c4bf6ba7f3817350b7a9ddffd3))
* a picture takes at most ten references, as designed ([81223d6](https://github.com/bruno-de-queiroz/anystudio/commit/81223d6f91ec0776923f2740aebdbe5b006809c0))
* a saved view has the light of the panorama in the camera view and in frames ([2ba11a4](https://github.com/bruno-de-queiroz/anystudio/commit/2ba11a4542cf116201c29fd8f15ff2c60d1363b6))
* a view added later stays when an older version is used or a change is undone ([fd41b17](https://github.com/bruno-de-queiroz/anystudio/commit/fd41b1761f3f44d5a77ed51cbb5a5929d9ec2521))
* a window that can't save says so at once, and can keep its own version ([c06f328](https://github.com/bruno-de-queiroz/anystudio/commit/c06f3288579e1573c6a1850a1ccc623dd6313ad4))
* **asset:** keep one version when a view is made again ([968f039](https://github.com/bruno-de-queiroz/anystudio/commit/968f039765cf69fa0384072694d797a104ca787c))
* **asset:** let the address follow states only when the asset lies over the page ([2cbc550](https://github.com/bruno-de-queiroz/anystudio/commit/2cbc550cbc2d9b98ae08a0713b18cc75133afb5d))
* deleting a frame or a scene leaves nothing behind; one place for shared helpers ([8f2fca1](https://github.com/bruno-de-queiroz/anystudio/commit/8f2fca19d6d9cdaa71791b4a147feb7cd8c713df))
* deleting a version of one view leaves the versions of the other views ([24aa269](https://github.com/bruno-de-queiroz/anystudio/commit/24aa2699e4a1771e9a7fc0e15dcfc31624b62773))
* every button that makes a picture is called Generate ([7227b23](https://github.com/bruno-de-queiroz/anystudio/commit/7227b23d3efe05a9748e6f2ac4c7f394b04bdf22))
* every button that makes a picture is called Generate ([559535d](https://github.com/bruno-de-queiroz/anystudio/commit/559535ddfe073ecef7a8ef9a0a59503b8e880b1c))
* lens names without a space, and a lens row that wraps ([eb780b0](https://github.com/bruno-de-queiroz/anystudio/commit/eb780b0fe528ee8cff4faea428a2d0ee15d351ba))
* lens names without a space, and a lens row that wraps ([024b6f0](https://github.com/bruno-de-queiroz/anystudio/commit/024b6f030da89d0f2f755a4638fb74bc5d44f5be))
* naming the usual LoRAs of a model changes nothing in the picture ([b71006d](https://github.com/bruno-de-queiroz/anystudio/commit/b71006d4c0e1c0f6dedeb419166bdbe5bb961753))
* no seam and nothing twice in a painted panorama, and its buttons keep their place ([87b1ef4](https://github.com/bruno-de-queiroz/anystudio/commit/87b1ef4839b2da179aea245e28a7722eb3b9f7dc))
* open shelves of a prop stay open, only its narrow slits are closed ([6b7af4b](https://github.com/bruno-de-queiroz/anystudio/commit/6b7af4bcf236efe3b4c7040c8276e1300e1661ef))
* P-Image is only offered where it paints, and a picture takes 16 references ([5b448fc](https://github.com/bruno-de-queiroz/anystudio/commit/5b448fcf33eb25b57738898680aad5e248d35ede))
* progress bars show the steps of the model again ([d2e6639](https://github.com/bruno-de-queiroz/anystudio/commit/d2e66393bf67b26e6ac9c7e39a2b407a3e973533))
* save and discard of an asset stand on the right ([ac54744](https://github.com/bruno-de-queiroz/anystudio/commit/ac54744d0d04c95b68f789f6417ff7ba8a51c9da))
* **stage:** no ref is read while drawing ([1570c40](https://github.com/bruno-de-queiroz/anystudio/commit/1570c403578d67c03a480a3a371dbe82940afce0))
* the button inside ComfyUI is tested with the new app ([a7ec003](https://github.com/bruno-de-queiroz/anystudio/commit/a7ec003700809d983ad63305ae97c869aca305f0))
* the button that reads the camera and figures from the picture is always there ([c08bd4a](https://github.com/bruno-de-queiroz/anystudio/commit/c08bd4a318810124d902c35ef9c688322299446f))
* the camera of a good picture seldom wins over the camera of a frame, and no squares are painted ([3150fef](https://github.com/bruno-de-queiroz/anystudio/commit/3150fef36d4fe724d05e8f2716fa7b7301481ee1))
* the chosen picture model is the one that paints ([3cbad32](https://github.com/bruno-de-queiroz/anystudio/commit/3cbad320d975d42d698b154aed1ed58fb806a9bc))
* the corners of a saved view meet the corners of the room, and frames see it in its own shape ([d8ecf8a](https://github.com/bruno-de-queiroz/anystudio/commit/d8ecf8a89ad5ddded675d6589ef1401aa3ce41dd))
* the loading of a preview or clip stays in the clip, and that of a picture in the picture ([f39299a](https://github.com/bruno-de-queiroz/anystudio/commit/f39299ae9834fc89134f7c5db9caa93301fe5737))
* the progress bar covers every step of a picture or clip, not only the sampling ([b618aad](https://github.com/bruno-de-queiroz/anystudio/commit/b618aaddd0449d4657f9b063f7d85a3f239d5cec))
* the progress of a clip of several frames shows on all of them ([c999e3c](https://github.com/bruno-de-queiroz/anystudio/commit/c999e3c4b842dbc8b064c54d6beab5b84501d574))
* the references of an asset's version are shown only in its editor ([84156f2](https://github.com/bruno-de-queiroz/anystudio/commit/84156f2aa72120cffa83c9d33e391ab3e951637c))
* the side views of a sheet face the right way, and cut-outs lose their pale edge ([e9286c9](https://github.com/bruno-de-queiroz/anystudio/commit/e9286c971124dbfd0fc838c6aae6da77552ee347))
* the size of a measured room can be changed though it is no whole step ([3d07c20](https://github.com/bruno-de-queiroz/anystudio/commit/3d07c20b5dd2878a972034148daf1c4374130262))
* **ui:** an opened asset closes, a lost state keeps its asset, one version for all views with their whole recipe ([084a913](https://github.com/bruno-de-queiroz/anystudio/commit/084a9139a09c1c04de7b755b8b6fb9369052c55c))
* **ui:** camera words for a camera turned to the left ([376ae3c](https://github.com/bruno-de-queiroz/anystudio/commit/376ae3cfa213c67e6b4faea59b06821c67d1d263))
* **ui:** floor plans are an asset type ([b74eafd](https://github.com/bruno-de-queiroz/anystudio/commit/b74eafd8b0c34f279131bfd8df374f5c0b6ba2f3))
* **ui:** show the first face of a character sheet in its small picture ([8a3e008](https://github.com/bruno-de-queiroz/anystudio/commit/8a3e0089a2f443ad71843fd1128e4523da6a1ac3))
* versions show the view that is picked, a new picture of any view is a version of its own, and a zoomable picture has a hand ([04bd552](https://github.com/bruno-de-queiroz/anystudio/commit/04bd552b6e3685bb0d4cd34e4a85707a10126574))
* what is being made is shown again after a refresh, and a view of an asset is not lost ([e9dcf29](https://github.com/bruno-de-queiroz/anystudio/commit/e9dcf292c84a8f571703caa04dbc854e9e8925b8))

### Features

* a background is called a scenario and has its own props, found in its picture and pinned in its camera ([d90626f](https://github.com/bruno-de-queiroz/anystudio/commit/d90626f057dd39e8bdada0f227f30084c743b50c))
* a chosen picture brings its camera and figures, and Extract assets knows the states of characters ([bc4989c](https://github.com/bruno-de-queiroz/anystudio/commit/bc4989c6d53598b49495e8e87042b8f58c95b924))
* a closed room is painted all around once, and new cameras use it ([f53de65](https://github.com/bruno-de-queiroz/anystudio/commit/f53de6545c62d5cba079d192f2407db80df18a84))
* a deleted scene takes its clips along, drawings open in full screen, and the floor plan is a row like the camera ([7fea4c8](https://github.com/bruno-de-queiroz/anystudio/commit/7fea4c855f7632c4c9524a4e902cc66e63581a69))
* a new view of a scenario is what its camera sees in the panorama, with what the text adds ([be9db79](https://github.com/bruno-de-queiroz/anystudio/commit/be9db794f59f11c0ca8342f5f9657a01f741d022))
* a place can be measured again, and its frames follow ([988ccc6](https://github.com/bruno-de-queiroz/anystudio/commit/988ccc6ebffcea2317654043197014bdbc080cc6))
* a prop found in a picture gets its sheet at once and stands in the camera view where it is seen ([b74c85e](https://github.com/bruno-de-queiroz/anystudio/commit/b74c85e6b3d114773a61336d8d59667356493449))
* a saved view is painted into the panorama, and props are extracted from the view that is shown ([4fe65ab](https://github.com/bruno-de-queiroz/anystudio/commit/4fe65ab6c2993917ea5c4a159b64e5f82514015a))
* a scenario is emptied of its extracted props, and its panorama is painted once after the last sheet ([959a290](https://github.com/bruno-de-queiroz/anystudio/commit/959a290df190043e0ef89d649dc05be43450b6d5))
* a small picture of the camera view beside its lens ([097dc22](https://github.com/bruno-de-queiroz/anystudio/commit/097dc227ddc36b1af52050c25bef87bbd2b3375c))
* a state is saved below its views ([6811bcc](https://github.com/bruno-de-queiroz/anystudio/commit/6811bcc83437dbb1e869baf02cb8fd1ed870885a))
* a still camera stays still and nobody extra walks into a clip ([57439f2](https://github.com/bruno-de-queiroz/anystudio/commit/57439f222800878652c8fa5570c03d9f6bb3caf7))
* a version of a frame shows the references it was made from ([dfb30db](https://github.com/bruno-de-queiroz/anystudio/commit/dfb30dba777212a9096c993af2ecb8275ef10d39))
* a version shows the references it was made from ([e99aff2](https://github.com/bruno-de-queiroz/anystudio/commit/e99aff2aaac4cb461a41b082bb75d35bc615057d))
* **asset:** offer the LoRAs in the editor ([a8875cf](https://github.com/bruno-de-queiroz/anystudio/commit/a8875cfed0055265fffecd5e12768612d6bde8b0))
* **asset:** paint a background from a floor plan ([7222d29](https://github.com/bruno-de-queiroz/anystudio/commit/7222d2950f92a1e0c4e4b93435a142ea9ef107e6))
* assets live on frames only, and a changed note of the film or a scene asks to make its pictures and clips again ([c6e3a5c](https://github.com/bruno-de-queiroz/anystudio/commit/c6e3a5c914e88bf59bf599cf60094cb864585f70))
* **asset:** studio and place camera in the editor, kept with the recipe ([a8aa257](https://github.com/bruno-de-queiroz/anystudio/commit/a8aa257a20cfe2f38ff33fb609dc6a38a68d2d84))
* earlier drawings and changed assets are marked, and only current drawings reach the clip ([29b2963](https://github.com/bruno-de-queiroz/anystudio/commit/29b296345b41638b7495ef514e144705582d0e41))
* every character has a mannequin of its own, and people are painted one at a time ([46a5ee2](https://github.com/bruno-de-queiroz/anystudio/commit/46a5ee2b72fe30e4cbc5e6ffdce38ff74f6eb69e))
* every picture of an asset gets the visual style of the film, unless it is switched off ([d421699](https://github.com/bruno-de-queiroz/anystudio/commit/d421699d35a43c51aca6c22b3c841d0b16862249))
* every save of a state makes its views again ([bf5f161](https://github.com/bruno-de-queiroz/anystudio/commit/bf5f16189ac961e8da915cf97fa652082e5306d9))
* expressions have a strength, and places get their real size ([87bab78](https://github.com/bruno-de-queiroz/anystudio/commit/87bab78588d1b642950bf1254370990887166711))
* film, scene and frame share the same three columns, and the notes of the film are read and written where the prompts look for them ([6b2b19a](https://github.com/bruno-de-queiroz/anystudio/commit/6b2b19a4cf95207c6e6a4609cddc7910b7adda8d))
* **frame:** layout as the old screen, camera panel beside the view, frame thumbnails ([d39b1c8](https://github.com/bruno-de-queiroz/anystudio/commit/d39b1c8ce606b5d254c20df8938a59ece3ba9825))
* how to use a picture sits behind a notes icon on its thumbnail ([31bc94c](https://github.com/bruno-de-queiroz/anystudio/commit/31bc94c3956afa7c59b7dcf2bd617be6f98c86f5))
* lens names and row as in the running app, and typing stays quick in long films ([72d6cc5](https://github.com/bruno-de-queiroz/anystudio/commit/72d6cc5e307fdc6ab4899cf25ed604fd3aefd68c))
* no seam in the panorama of a room, and the camera view shows it on the walls ([078bfab](https://github.com/bruno-de-queiroz/anystudio/commit/078bfab4c4234891a471a4b03ebf21f5d30ea95c))
* one camera stage and pose controls for frames and assets ([12573b4](https://github.com/bruno-de-queiroz/anystudio/commit/12573b4d66d0a2f24e6f7ce4d9d501aa30601401))
* one floating camera toolbar over frames and assets, in the same place as the picture ([be45638](https://github.com/bruno-de-queiroz/anystudio/commit/be45638585b28dc06ccb6adb3cd045fc0538bebb))
* one seed for the whole film, and the dice switches random numbers on ([23f35a9](https://github.com/bruno-de-queiroz/anystudio/commit/23f35a93c26cfb8da2913a76548786d3d43b02b3))
* paint small faces again and make drafts at full size ([c27538c](https://github.com/bruno-de-queiroz/anystudio/commit/c27538c27c4048036a5301a02f7744ca75e59e4e))
* paint the small faces of clips again ([9cf52ea](https://github.com/bruno-de-queiroz/anystudio/commit/9cf52eaabd5870003a606d134e4a7003ad7556a3))
* people, props and cameras are painted over what the 3D view shows ([3d833da](https://github.com/bruno-de-queiroz/anystudio/commit/3d833da7792edede36f4b1ed4f07064a3eb5bcbe))
* places are measured with MoGe 3 ([f196847](https://github.com/bruno-de-queiroz/anystudio/commit/f196847d2848a0a6ebe6b660029db5c2eb9bca7f))
* **prompts:** port the clip texts and requests to TypeScript ([7660909](https://github.com/bruno-de-queiroz/anystudio/commit/766090918e5eb301ec2bcd2931cb16a0d523895f))
* **prompts:** port the picture texts to typed modules ([7630ef9](https://github.com/bruno-de-queiroz/anystudio/commit/7630ef91b29697a9954504bd86a4a88eb0270922))
* props of a scenario are painted from their sheets, and a room can be a box or a sphere with its own sizes ([0fc3534](https://github.com/bruno-de-queiroz/anystudio/commit/0fc3534c4651998277b8ae09c3d5b4d8679b25b7))
* props of a scenario stand in true perspective, from the shape that is measured on their sheets ([3af377f](https://github.com/bruno-de-queiroz/anystudio/commit/3af377f8333298dddec56258cbc545e3edb9a0f5))
* rooms are painted sharp and in one go from the measured room, and their panorama has every corner in its place ([63a979d](https://github.com/bruno-de-queiroz/anystudio/commit/63a979d2ae0b90f38360cf0fefed2f467f3810c4))
* See panorama shows the whole room in the preview of a background ([c59ab2e](https://github.com/bruno-de-queiroz/anystudio/commit/c59ab2eca047b60885a988d1fbe4aedf75ba161c))
* **shell:** header as in the old page, with the play button ([e398505](https://github.com/bruno-de-queiroz/anystudio/commit/e398505a2d831d0601fdd49275c0f537050246ca))
* **stage:** camera views of frames and assets, wired into the shell ([6ab24dc](https://github.com/bruno-de-queiroz/anystudio/commit/6ab24dca45ccd5efd818aad12da8b3363d9bb0e7))
* **stage:** name tags, blocked figures, awaiting cut-outs, own Ctrl+Z first ([56eda90](https://github.com/bruno-de-queiroz/anystudio/commit/56eda9001184c9375fd678115a49714c4f7497f9))
* **stage:** pictures for a request, thumbnails and the stage tools ([41efaa1](https://github.com/bruno-de-queiroz/anystudio/commit/41efaa1ec868ae2290d2bd9a4993ed2fc99be4e4))
* **stage:** the film as a stage scene, its changes and the model jobs ([b43d15a](https://github.com/bruno-de-queiroz/anystudio/commit/b43d15a678715307ca07a6bec1fa6327ce828d30))
* states and their values stand on the left of an asset, and adding is a plus everywhere ([ffdba69](https://github.com/bruno-de-queiroz/anystudio/commit/ffdba6952d6c36130c09dfa2c0012cc5fa2a4609))
* **store:** the first save in format 2 keeps the old film as project-v1.json ([e6540db](https://github.com/bruno-de-queiroz/anystudio/commit/e6540db1b614170f8ce00f609966c8dbbc91690f))
* the AnyStudio Clip node makes every clip ([0050511](https://github.com/bruno-de-queiroz/anystudio/commit/005051175f94523549b95fee04670dec00818fde))
* the app makes every picture through the one route ([16b5b2c](https://github.com/bruno-de-queiroz/anystudio/commit/16b5b2c01a6f74ea244bb56b1c5cab1b8395a51f))
* the asset itself stands on the left of its sheet, its states on the right ([ce0c1a2](https://github.com/bruno-de-queiroz/anystudio/commit/ce0c1a2ed323ca5c61fc8443506adb91ac72397d))
* the camera and pose of an asset reach the picture model ([479e59d](https://github.com/bruno-de-queiroz/anystudio/commit/479e59dba5e0366d09b2b42f0e679ca4d87fd62f))
* the camera and the ragdolls decide the picture, not a prompt box ([d910d1d](https://github.com/bruno-de-queiroz/anystudio/commit/d910d1dd86ec2351eda4673a4349c65f7418f625))
* the camera view shows sizes, and places are measured with doors and chairs ([73bf801](https://github.com/bruno-de-queiroz/anystudio/commit/73bf801977d5cbc8346bb6b3fc0ca0ec7b130af0))
* the columns of the drawer can be resized by dragging the lines between them ([53b6e90](https://github.com/bruno-de-queiroz/anystudio/commit/53b6e90c4204f6e9e424be9bc937ec4f12a4ede4))
* the format is chosen when a film is made, and the floor plan is removed for now ([e99d654](https://github.com/bruno-de-queiroz/anystudio/commit/e99d654c72f44d8171955faa9073fd103e69fbe0))
* the inside of the clip node is clips.build ([1b4a869](https://github.com/bruno-de-queiroz/anystudio/commit/1b4a86987a713c9249cc84edde4ea75e7abb86c7))
* the page of a background shows its whole room and can paint it again ([f1e375e](https://github.com/bruno-de-queiroz/anystudio/commit/f1e375e84c519a34f639f73a815c9bc5200cf252))
* the states of an asset lie in their own frame, and their own look and size in a collapsed panel ([939acd7](https://github.com/bruno-de-queiroz/anystudio/commit/939acd7c6ce4a0c194a79b0389b8289f724e2d1a))
* the status of a frame stands in its header ([ffc8c74](https://github.com/bruno-de-queiroz/anystudio/commit/ffc8c74ff377700c51e2e71696aff84b7038e3f1))
* the things of a place are painted close up once, so a near camera sees them clearly ([67ba616](https://github.com/bruno-de-queiroz/anystudio/commit/67ba616d90cf5435956a46022afc42e4b22a6db5))
* the turntable picture can be moved, and model, megapixels and layout stand first in the generate bar ([746eead](https://github.com/bruno-de-queiroz/anystudio/commit/746eead29a00f34630c206443910628ab7b12ca2))
* things in front of a person are painted after the people ([bec14b3](https://github.com/bruno-de-queiroz/anystudio/commit/bec14b3310e5e02c5f665f55fff2b24a812506dc))
* **ui:** a React wrapper for the stage view ([7ada625](https://github.com/bruno-de-queiroz/anystudio/commit/7ada62542fe7cd01394ef62d8423fe7aed7958d7))
* **ui:** a small store and the server as the state needs it ([27b44fc](https://github.com/bruno-de-queiroz/anystudio/commit/27b44fc31222373d41c0a210aa699ccf236cd5a5))
* **ui:** contexts for film, selection, jobs and overlay ([2934ed2](https://github.com/bruno-de-queiroz/anystudio/commit/2934ed2f1e83a8bdf9d91e0dfd4563957d1d15b4))
* **ui:** draw the stage and the pictures for the picture node ([ef6b7fe](https://github.com/bruno-de-queiroz/anystudio/commit/ef6b7feb90a4c7dc26ac8768e8506b543ddd1979))
* **ui:** figure maths for poses, joints, grips, skeleton and undo ([61ef146](https://github.com/bruno-de-queiroz/anystudio/commit/61ef146e0c613f91a5517e08e0ec14258a08b2f4))
* **ui:** film and scene sheets laid out as before ([aa7b194](https://github.com/bruno-de-queiroz/anystudio/commit/aa7b194de563c775d469704b9a4b42ab9e05dd6d))
* **ui:** film settings for LoRAs and ControlNet, roles, formats and frame changes in the model ([2fc5d1a](https://github.com/bruno-de-queiroz/anystudio/commit/2fc5d1ac8051a6dcab3e5f4a95e7e9b927eb1f06))
* **ui:** job progress, zoom and transition dialog; the panel tells every setting ([a40f193](https://github.com/bruno-de-queiroz/anystudio/commit/a40f193020c2447ef3e43a5d3bd333fecd48b523))
* **ui:** jobs whose progress draws nothing ([43e7c7e](https://github.com/bruno-de-queiroz/anystudio/commit/43e7c7e190e68bc73f3428ffaef3b3d790471f82))
* **ui:** one clip panel with MiniMax H3, quality, LoRAs and one button ([6ea7041](https://github.com/bruno-de-queiroz/anystudio/commit/6ea7041c7df55b062101fb086e51ec0acee21218))
* **ui:** picture requests for real places, block rooms and assets, checked against the old app ([05b910a](https://github.com/bruno-de-queiroz/anystudio/commit/05b910aa4f1244dec349cee59b39c3412c89285c))
* **ui:** port floor plan rooms and plan logic to typed modules ([656edc9](https://github.com/bruno-de-queiroz/anystudio/commit/656edc937c0ffd1aed4becd75e56ee886ab1063f))
* **ui:** port the flow of a film to typed pure functions ([7bdaf4c](https://github.com/bruno-de-queiroz/anystudio/commit/7bdaf4cd67155dbaaf66796100a898852e0cfc25))
* **ui:** real Prompts from the project, wip ([c3ea7c7](https://github.com/bruno-de-queiroz/anystudio/commit/c3ea7c7aadbfd1807a4e09af2adcfc787dbd0573))
* **ui:** scene heading, delete and close in the sheet header ([99c7971](https://github.com/bruno-de-queiroz/anystudio/commit/99c7971ba69c56cbec6aedf9638cd572e63147cf))
* **ui:** send complete picture requests through the real Prompts ([22273a5](https://github.com/bruno-de-queiroz/anystudio/commit/22273a56f681fcc42b6806c59775c4aa6369da06))
* **ui:** small reference tiles for film and scene, shared new-asset and library choices, drawings follow the format ([6d93039](https://github.com/bruno-de-queiroz/anystudio/commit/6d9303998840795075d01b8b9a420572a93ba011))
* **ui:** the app's page with its router, header, layout and places for the screens ([ca03386](https://github.com/bruno-de-queiroz/anystudio/commit/ca033860cf819949a82d4e0b884e888f3150cc56))
* **ui:** the contract for having something made ([2879d6e](https://github.com/bruno-de-queiroz/anystudio/commit/2879d6e30f7a8fec2a204b4e05d6351fe4140a2e))
* **ui:** the film store with undo, saving and out-of-date marks ([45ba4c1](https://github.com/bruno-de-queiroz/anystudio/commit/45ba4c1e95bc885bd0111eecae9b3154a9139c34))
* **ui:** the real Make, the page's messages to its host, and tests of the shell ([d0e69e1](https://github.com/bruno-de-queiroz/anystudio/commit/d0e69e1450d11cc36cb631751b9e00d7367d66f3))
* **ui:** the screen of one frame ([394df18](https://github.com/bruno-de-queiroz/anystudio/commit/394df18969a9718a77b8d0c243460d5271568b62))
* **ui:** the stage scene as data and its pure maths ([c8d6b38](https://github.com/bruno-de-queiroz/anystudio/commit/c8d6b38a30fab33d4dac491b0074131a5e91dcec))
* **ui:** the stage view with its gestures, drawing only on change ([9378406](https://github.com/bruno-de-queiroz/anystudio/commit/937840653a23bdb21290c5228fcbc96ae2cc0782))
* **ui:** timeline as before, with pacing, speed and playing in their own panel ([9150044](https://github.com/bruno-de-queiroz/anystudio/commit/9150044ce7a0db0dbd3fefce845f3a076a94c8b6))
* **ui:** typed calls for the job routes, the websocket and ComfyUI's refusals ([a82460f](https://github.com/bruno-de-queiroz/anystudio/commit/a82460f9f615b3003d8bdca2806763fa94be8b81))
* **ui:** what the frame screen asks for: clip texts, found things, the next frame, choosing an asset ([0996f95](https://github.com/bruno-de-queiroz/anystudio/commit/0996f9590bea856912c39adc800d29cb3b22780c))
* **ui:** zod schema of format 2, the table of knobs and typed calls to the server ([167954d](https://github.com/bruno-de-queiroz/anystudio/commit/167954d0d19b51081614c5ab6793749134ddbe42))

# [0.4.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.3.0...v0.4.0) (2026-12-24)

### Features

* choose the size of a frame, and one seed field with a random button everywhere ([498e3d7](https://github.com/bruno-de-queiroz/anystudio/commit/498e3d7c488b11c693efcdf130c3c8d4996942ab))

# [0.3.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.2.0...v0.3.0) (2026-12-23)

### Features

* add a face close-up sheet and an all-angles sheet for characters ([d7a6116](https://github.com/bruno-de-queiroz/anystudio/commit/d7a6116058c8588d934917ba4e9b9501e998dcb6))
* delete assets and versions, add weight and width, warn about changed assets ([1d3c711](https://github.com/bruno-de-queiroz/anystudio/commit/1d3c711c65ce9372d0e27c215accaa491ecd06d1))
* keep an asset's own fields open, and give each view its own Edit ([aa15ae4](https://github.com/bruno-de-queiroz/anystudio/commit/aa15ae4f2d5a24ebbbcea2355d76bb0e7e93778d))
* lifelike characters and props, and six views in the first character sheet ([326cfa2](https://github.com/bruno-de-queiroz/anystudio/commit/326cfa2220767e0744bdfa766c23f77d291a2999))
* lifelike in every style, without making people older ([1bcc1bc](https://github.com/bruno-de-queiroz/anystudio/commit/1bcc1bcddb4c1c0fa6ae4dcad600d531cfd50e7d))
* place people and the camera in 3D, and let MiniMax H3 follow their poses ([12e73ed](https://github.com/bruno-de-queiroz/anystudio/commit/12e73ed217ba9ff6ff55fd45ab3ada602546821a))
* rework assets, add prop sheets, free look and the ControlNet tab ([d4b0f34](https://github.com/bruno-de-queiroz/anystudio/commit/d4b0f349f7460852b78c78fe1efad0a720cd76d4))
* show and change the seed of every generated picture ([f9e659e](https://github.com/bruno-de-queiroz/anystudio/commit/f9e659e8d6f06e01aa4e1ec8e2d5064756c07c55))

# [0.2.0](https://github.com/bruno-de-queiroz/anystudio/compare/v0.1.0...v0.2.0) (2026-12-23)

### Features

* make props and backgrounds, follow a floor plan, delete a film ([5668d14](https://github.com/bruno-de-queiroz/anystudio/commit/5668d14cd122e2f37160fccd42b3054f0770c8f4))
* zoom into the picture of a frame and compare its versions ([325e7c2](https://github.com/bruno-de-queiroz/anystudio/commit/325e7c2ba38a84a0b536bb6663ed4f8e2083ed91))

## 0.1.0

First release.
