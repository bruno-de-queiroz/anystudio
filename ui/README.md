# The interface in TypeScript and React

`docs/STRUCTURE.md` is the design. This folder builds one script, `app/ui.js` (global `UI`), which `app/index.html` loads before the old scripts. The built file is in the repository, so users need no Node.

```
cd ui
npm ci
npm run typecheck
npm test
npm run build     # writes app/ui.js; commit it with the change that made it
```

`src/model/` holds the data: the types, the move from format 1 (`migrate`), links, states and `flat` (one state in the old shape). `src/components/` holds the shared parts. They use the class names of `app/app.css` and know nothing about the app's globals.

## Components

| Component | What it is |
|---|---|
| `Button` | plain, `go`, `bare` or `danger`, with or without an icon |
| `IconButton` | an icon with a label for the tooltip and screen readers |
| `Icon` | the line drawings (`icons.ts`) |
| `Field`, `Fact`, `TextField`, `TextArea`, `NumberField` | label and control, a fact to read, a counter, a unit |
| `Select` | a list from options |
| `Checkbox` | a tick with its label |
| `Tabs` | tabs with arrow keys |
| `Segmented` | one of a few: `md`, lens row, floor plan tools |
| `Dialog`, `ConfirmDialog` | the modal window, and the question before something is done |
| `AssetTile` (with `Thumb`) | one asset as a picture with its name |
| `AssetGrid` (with `AddTile`) | tiles in rows |
| `AssetPicker` | what opens to choose an asset |
| `SectionHeader` | a label row with its button |
| `ReferenceList` | the assets of one type in a frame |
| `StateSelect` | which state of an asset |
| `VersionStrip` | former versions |
| `ProgressBar` | the bar over a picture |
| `Toast` | the message with Undo |
| `UploadButton` | choose files |
| `SeedField`, `ModelSelect`, `MegapixelSelect` | the settings of a new picture |
| `GenerateRow` | those settings, the main button and a hint, pinned |
| `FloatingPanel` | the panel over a camera view |
| `PictureStage` | a picture or canvas with corner buttons and a flyout |

## Worklist: where the old scripts still build these by hand

| Old place | Use |
|---|---|
| `ic`, `ib`, `setIc` (app.js) | `Icon`, `IconButton` |
| `show` (app.js) | `Dialog` |
| `lib` (app.js) | `Dialog`, `AssetGrid`, `AssetTile`, `Field`, `UploadButton` |
| `refBox` (app.js) | `ReferenceList` |
| `tiles`, `picker`, `likeBox` (app.js) | `AssetPicker`, `AssetGrid`, `AssetTile` |
| `classes`, `viewSel`, `howIn` (app.js) | `ReferenceList`, `StateSelect` |
| `viewStrip`, `versHtml` (app.js) | `VersionStrip`, `AssetGrid`, `UploadButton` |
| `view`, `folderSel`, `keptHtml`, `sharedHtml`, `fact`, `area` (app.js) | `Dialog`, `Field`, `Fact`, `Select`, `Checkbox`, `PictureStage` |
| `inFrames` (app.js) | `SectionHeader`, `StateSelect` |
| `delAsset`, `delVer`, `delVers` (app.js) | `ConfirmDialog` |
| `delFilm` (engine.js), `delS` (flow.js) | `ConfirmDialog` |
| `films` (engine.js) | `Dialog`, `TextField`, `Button` |
| `charPage`, `refPick` (app.js) | `Dialog`, `PictureStage`, `Field`, `Select`, `UploadButton`, `AssetPicker`, `ModelSelect`, `MegapixelSelect`, `SeedField`, `Checkbox` |
| `seedBox`, `seedC` (app.js), `seedIn` (engine.js) | `SeedField` |
| `pmSel` (engine.js) | `ModelSelect` |
| `mpSel` (app.js) | `MegapixelSelect` |
| `genBar` (app.js) | `GenerateRow` |
| `genForm`, `drawBox`, `found` (app.js) | `TextArea`, `SectionHeader`, `Button`, `AssetTile` |
| `frameEd`, `pickForm` (app.js) | `Tabs`, `Segmented`, `PictureStage`, `UploadButton` |
| `insp`, `fmtBox`, `meter` (app.js) | `Tabs`, `Field`, `Select`, `TextArea`, `SectionHeader` |
| `clipTab`, `nextTab` (app.js) | `Segmented`, `PictureStage`, `ProgressBar`, `ModelSelect`, `Button` |
| `camTab`, `camBar`, `camPic` (app.js), `camKeys`, `eyeTabs`, `eyeView`, `stageBar`, `whoBox` (stage.js) | `FloatingPanel`, `PictureStage`, `Segmented`, `Tabs`, `Checkbox`, `NumberField` |
| `zoomF`, `zoomBar` (app.js) | `Dialog`, `IconButton`, `Button` |
| `roomHtml` (app.js) | `Segmented`, `Select`, `NumberField` |
| `trn` (app.js), `trnScene`, `flowTab`, `flowFilm` (flow.js) | `Dialog`, `Segmented`, `Field`, `Button` |
| `planBox`, `plPick` (plan.js) | `SectionHeader`, `Dialog`, `UploadButton` |
| `barOf`, `progress` (engine.js) | `ProgressBar` |
| `toast` (app.js) | `Toast` |
