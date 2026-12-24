/* Each role writes notes for the film, a scene or one frame. A frame uses its own note, then the scene's, then the film's. */
import type { Level } from './types';

type Fields = [key: string, label: string][];
export type RoleId = 'director' | 'art' | 'photo' | 'sound';

export const ROLES: Record<RoleId, { n: string } & Record<Level, Fields>> = {
  director: {
    n: 'Director',
    film: [['story', 'Story in one line'], ['tone', 'Tone']],
    scene: [['head', 'Scene heading'], ['purpose', 'What changes in this scene'], ['mood', 'Mood']],
    frame: [],
  },
  art: {
    n: 'Art',
    film: [['style', 'Visual style'], ['palette', 'Colour palette'], ['world', 'World and period']],
    scene: [['dressing', 'Set dressing and props'], ['wardrobe', 'Wardrobe'], ['palette', 'Colour palette']],
    frame: [['feature', 'What to feature in this shot'], ['dressing', 'Set dressing and props'], ['wardrobe', 'Wardrobe']],
  },
  photo: {
    n: 'Photography',
    film: [['lens', 'Lenses'], ['texture', 'Contrast and texture']],
    scene: [['light', 'Light'], ['temp', 'Colour of the light'], ['camera', 'Camera style'], ['lens', 'Lenses']],
    frame: [['light', 'Light'], ['move', 'Camera movement'], ['focus', 'Focus']],
  },
  sound: {
    n: 'Sound',
    film: [['world', 'Sound world'], ['music', 'Music'], ['voice', 'Voices']],
    scene: [['ambience', 'Background sound'], ['room', 'Acoustics'], ['music', 'Music']],
    frame: [['fx', 'Sounds in this shot'], ['voice', 'How the line is said'], ['music', 'Music']],
  },
};

/** How much fits in one note. */
export const NOTE_LIMIT: Record<Level, number> = { film: 100, scene: 160, frame: 120 };
