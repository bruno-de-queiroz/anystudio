# The interface in TypeScript and React

`docs/STRUCTURE.md` is the design. This folder builds `app/ui.js` and `app/ui.css`, which `app/index.html` loads. Both built files are in the repository, so users need no Node.

```
cd ui
npm ci
npm run typecheck
npm run lint      # also checks which folder may import which
npm test
npm run build     # writes app/ui.js and app/ui.css; commit them with the change that made them
```

| Folder | What is in it |
|---|---|
| `src/model/` | the data: the zod schema of format 2 and its types, the move from format 1 (`migrate`), links, states, `flat` (one state in the old shape), picture sizes, `knobsFor` |
| `src/api/` | typed calls to our routes and to ComfyUI's, `ApiError`, query options |
| `src/components/` | `atoms/`, `molecules/`, `organisms/`, see `docs/STRUCTURE.md` |
| `src/routes.ts`, `src/shell/`, `src/main.tsx` | the hash routes, the page around the screens and its start |
| `src/make/` | the one way in which a screen has something made |
| `src/screens/` | one folder for each screen, see its README |

## Looks

`src/theme.css` is the one place for colours and sizes of the app. Tailwind runs without its reset, every class starts with `tw:`, and one unit of spacing is one pixel.

Two utilities for the same property don't win in the order they are written. A component's look is complete in itself; who changes it from outside marks the class with `!` at its end (`tw:p-6!`).

## Components

| Size | Components |
|---|---|
| atoms | `Badge`, `Button`, `Checkbox`, `Dialog`, `FileInput`, `Icon`, `IconButton`, `Input`, `Popover`, `ProgressBar`, `Select`, `Slider`, `Switch`, `Tabs`, `TextArea`, `Thumb`, `Toaster`, `Tooltip`, `Warning` |
| molecules | `AddTile`, `AssetTile`, `CheckField`, `Collapsible`, `ConfirmDialog`, `Fact`, `Field`, `FloatingPanel`, `LoraList`, `MegapixelSelect`, `ModelSelect`, `NoteButton`, `NoteField`, `NumberField`, `NumberSlider`, `PictureRow`, `PictureStrip`, `ReferenceItem`, `SectionHeader`, `SeedField`, `Segmented`, `StageSize`, `StateSelect`, `StrengthField`, `TextAreaField`, `TextField`, `UploadButton`, `VersionStrip`, `ZoomImage` |
| organisms | `AssetGrid`, `AssetPicker`, `CameraPanel`, `CameraStage`, `Columns`, `GeneratePanel`, `JobProgress`, `LinkedAssets`, `NoteFields`, `NotesPanel`, `PicturePicker`, `PictureStage`, `PoseControls`, `ReferenceList`, `TransitionDialog` |

Reuse one of these before writing markup. A new component needs a reason why none of them fits.

Each takes and passes on `data-*`: the tests find elements by them.

## Recorded results

The `old-*.json` files in `src/lib/` hold what the first version of the app answered. The tests compare with them. That code is gone, so they can't be recorded again.
