import { describe, expect, it } from 'vitest';
import { figure, stageFilm } from '../../../../stage/sample';
import { frameAsk, frameInput, framePictures, frameRequest, frameWay, type PersonFacts, type SceneFacts } from '..';

const person = (more: Partial<PersonFacts> = {}): PersonFacts => ({ id: 'mara', turnDeg: 0, looks: 'left', at: [100, 100, 200, 400], cut: '', child: false, liftsClothes: false, pose: 'The person stands.', ...more });
const facts = (more: Partial<SceneFacts> = {}): SceneFacts => ({ place: 'room.png', people: [person()], things: [], around: 'room', ...more });

function made(scene: Partial<SceneFacts> = {}, { film = {}, frame = {}, model = 'h3image', more = [] }: { film?: object; frame?: object; model?: string; more?: object[] } = {}) {
  const p = stageFilm({ stage: { n: 'room', who: { mara: figure() }, sel: '' }, ...frame }, { pm: model, ...film });
  p.assets.push(...(more as typeof p.assets));
  const f = { ...frameInput(p, 1), model: model as 'h3image' };
  const stage = { facts: facts(scene), models: [{ id: 'qwen' as const }, { id: 'h3image' as const }] };
  return { f, stage, request: frameRequest(f, { format: '16:9', seed: 11, megapixels: 2 }, stage) };
}

describe('a frame redrawn from the view of the panorama', () => {
  it('is one request with the view and the sheet of the person', () => {
    const { f, stage, request } = made();
    expect(frameWay(f, stage)).toBe('whole');
    expect(request).toMatchObject({ model: 'h3image', seed: 11, width: 1856, height: 1056, images: ['@plan', 'mara.png', 'room.png'], faces: [] });
    expect(['place', 'people', 'spots', 'front'].filter((k) => k in request)).toEqual([]);
    expect(request.prompt).toContain('<image1> is only a plan of the space');
    expect(request.prompt).toContain('The grey figure in <image1> is the person of <image2>');
    expect(request.prompt).toContain('The person stands. ');
    expect(request.prompt).toContain('Nobody else is there.');
    expect(framePictures(f, stage).map((x) => x.i).sort()).toEqual(['mara.png', 'room.png']);
    expect(frameAsk(f, stage)).toContain('<image2>  Mara');
  });

  it('shows the props of the place up close, after everybody', () => {
    const { f, stage, request } = made({ props: ['wooden shelf', 'round rug', 'stool'] });
    expect(request.images).toEqual(['@plan', 'mara.png', '@things', 'room.png']);
    expect(request.prompt).toContain('<image3> shows the things of <image1> up close: the wooden shelf, the round rug and the stool.');
    expect(framePictures(f, stage).map((x) => x.i)).not.toContain('@things');
    expect(made({ props: ['stool'] }).request.prompt).toContain('up close: the stool. In <image1>');
    expect(made({ props: [] }).request.images).toEqual(['@plan', 'mara.png', 'room.png']);
  });

  it('sends a plan of a room, and takes its materials from the photo', () => {
    const { f, stage, request } = made({ surfaces: ['walls', 'floor'], props: ['stool'] });
    expect(request.images).toEqual(['@plan', 'mara.png', '@things', 'room.png']);
    expect(request.prompt).toMatch(/^<image1> is only a plan of the space: .*the real materials of <image4>, /);
    expect(request.surfaces).toBe('@panorama');
    expect(request.prompt).toContain('{made: walls, floor} These are only the materials.');
    expect(request.prompt).toMatch(/<image4> is a finished picture of the same place from another camera\. .*the same fine detail\.$/);
    expect(framePictures(f, stage).filter((x) => x.i === 'room.png')).toHaveLength(1);
    expect(request.prompt).not.toMatch(/window|beam|overhead|moulding|ceiling/);
    expect(made({ surfaces: ['walls', 'mouldings', 'ceiling'], window: true }).request.prompt).toContain('on the walls and overhead stays exactly where it is, as large as it is, whole and sharp: each window with the view through it, each beam.');
  });

  it('sends a plan of an open place too, and the photo for how it is painted', () => {
    const { request } = made({ around: 'open', surfaces: ['ground', 'sky'] });
    expect(request.images).toEqual(['@plan', 'mara.png', 'room.png']);
    expect(request.surfaces).toBe('@panorama');
    expect(request.prompt).toContain('{made: ground} {if water: The water has fine small ripples, in the colours of <image1>.} The sky is painted with the same fine detail as in <image3>');
    expect(request.prompt).toMatch(/^<image1> is only a plan of the space: .*the real materials of <image3>, .*the same brushwork\. Nothing is added that <image1> does not show\.$/);
  });

  it('names no water and no sky that the camera does not see', () => {
    expect(made({ around: 'open', surfaces: ['ground'] }).request.prompt).toContain('{made: ground} All that');
    expect(made({ around: 'open', surfaces: ['ground'] }).request.prompt).not.toMatch(/water|sky/);
    const up = made({ around: 'open', surfaces: ['sky'] }).request;
    expect(up.prompt).not.toMatch(/water|ground/);
    expect(up.prompt).toContain('{things: There stand, near and far, exactly where and as large as <image1> shows them:}');
    expect(up.surfaces).toBe('@panorama');
    expect(made({ around: 'open', surfaces: [] }).request.prompt).toContain('{things: There stand');
  });

  it('names a thing that somebody has put in the frame, or it would be left out', () => {
    const lamp = { id: 'lamp', t: 'Prop', n: 'Lamp', states: [{ id: 'lamps', n: 'Default', views: [{ id: 'lampv', n: '', i: 'lamp.png' }] }] };
    const inFrame = (more: object) => made({ things: [{ id: 'lamp', tiny: false, ...more }] }, { more: [lamp], frame: { links: [{ a: 'mara', s: 'maras' }, { a: 'room', s: 'rooms' }, { a: 'lamp', s: 'lamps' }] } }).request;
    expect(inFrame({}).prompt).toContain('The Lamp in <image1> is the thing in <image3>: there one time, at its place and in its size.');
    expect(inFrame({}).images).toEqual(['@plan', 'mara.png', 'lamp.png', 'room.png']);
    const held = inFrame({ front: true, held: { by: 'mara', hand: 'left hand' } });
    expect(held.prompt).toContain('The left hand of the person holds the Lamp, the thing in <image3>, with the fingers closed around its handle or edge.');
    expect(held.prompt).not.toContain('The Lamp in <image1>');
    expect(held.images).toEqual(['@plan', 'mara.png', 'lamp.png', 'room.png']);
  });

  it('has the things named that are still a part of the panorama', () => {
    expect(made({ surfaces: ['walls'], furnished: true }).request.prompt).toContain('{things: In the room stand and hang, exactly where and as large as <image1> shows them:}');
    expect(made({ surfaces: ['walls'], furnished: false }).request.prompt).not.toContain('{things');
  });

  it('names people from left to right, whatever is nearer', () => {
    const two = [person({ at: [900, 0, 100, 400] }), person({ at: [100, 0, 100, 400], pose: 'The person sits.' })];
    const { prompt } = made({ people: two }).request;
    expect(prompt).toMatch(/figure on the left in <image1> is the person of <image2>.*The person sits\..*figure on the right in <image1> is the person of <image3>/);
    const four = [0, 1, 2, 3].map((n) => person({ at: [n * 100, 0, 90, 400] }));
    expect(made({ people: four }).request.prompt).toContain('The third grey figure from the left');
  });

  it('says that an empty place is empty, and speaks of no walls outside', () => {
    expect(made({ people: [] }).request.prompt).toContain('The room is empty of people.');
    const open = made({ people: [], around: 'open' }).request.prompt;
    expect(open).toContain('Nobody is there.');
    expect(open).not.toMatch(/wall|ceiling|room/);
  });

  it('says who is seen from behind, and shows no face or mood of them', () => {
    const { prompt } = made({ people: [person({ turnDeg: 170, looks: 'right' })] }).request;
    expect(prompt).toContain('seen from behind, with the back to the camera and the face away from it.');
    expect(prompt).toContain('and with the hair, the clothes and the shoes of <image2>');
    expect(made({ people: [person({ turnDeg: 80, looks: 'right' })] }).request.prompt).toContain('faces the right of the picture');
  });

  it('names nothing of a person that the edge of the picture cuts off', () => {
    const { prompt } = made({ people: [person({ cut: 'legs' })] }).request;
    expect(prompt).toContain('cuts the person off at the legs');
    expect(prompt).not.toMatch(/shoes|The person stands/);
  });

  describe('the light and the colours', () => {
    const light = (d: object, own = false) => made({}, own ? { frame: { d } } : { film: d }).request.prompt;

    it('gives a light as a tint, without the window it names', () => {
      const said = light({ photo: { light: 'Warm evening light from the window' } });
      expect(said).toContain('like a colour filter on the camera: Warm evening light.');
      expect(said).not.toContain('Relight');
      expect(made().request.prompt).not.toContain('colour filter');
      expect(light({ photo: { light: 'Daylight from the window' } })).not.toContain('colour filter');
    });

    it('leaves the light of a scene under the sky to the panorama, but not that of a frame', () => {
      const d = { photo: { light: 'Soft dawn from the left' } };
      expect(made({ around: 'open' }, { film: { d } }).request.prompt).not.toContain('dawn');
      expect(made({ around: 'open' }, { frame: { d } }).request.prompt).toContain('Relight <image1>: Soft dawn from the left.');
    });

    it('leaves a lamp of the scene to the panorama, but always sends what is said of the frame', () => {
      const d = { photo: { light: 'One warm lamp, cold window' }, art: { palette: 'Gold against blue' } };
      expect(light(d)).not.toMatch(/lamp|colour filter|Gold/);
      expect(light(d, true)).toContain('Relight <image1>: One warm lamp, cold window.');
      expect(light(d, true)).not.toMatch(/colour filter|even brightness/);
      expect(light(d, true)).toContain('The colours: Gold against blue.');
    });
  });

  it('leaves a place without a panorama, and every other model, as they were', () => {
    const { f, stage } = made({}, {});
    expect(frameWay(f, { ...stage, facts: { ...stage.facts, around: undefined } })).toBe('cast');
    expect(frameWay({ model: 'qwen' }, stage)).toBe('cast');
  });
});
