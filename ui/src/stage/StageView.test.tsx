import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { StageScene } from '../lib/stage';
import { StageView } from './StageView';

it('has the shape of the film before anything is drawn, so that what lies in its corner does not jump', () => {
  const scene = { format: { width: 1080, height: 1920 } } as StageScene;
  expect(renderToStaticMarkup(<StageView scene={scene} layers={{ texture: true, controlNet: false }} selected="" />)).toContain('width="960" height="1707"');
});
