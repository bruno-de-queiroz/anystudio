// @vitest-environment jsdom
// the list below is of pairs, not of siblings
/* oxlint-disable react/jsx-key */
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import {
  AddTile, AssetGrid, AssetPicker, PicturePicker, AssetTile, Badge, Button, CameraPanel, CheckField, Checkbox, Collapsible, ConfirmDialog, Dialog, Fact, Field,
  FileInput, FloatingPanel, GeneratePanel, Icon, IconButton, Input, LoraList, MegapixelSelect, ModelSelect, NumberField,
  NumberSlider, PictureStage, Popover, ProgressBar, ReferenceItem, ReferenceList, SectionHeader, SeedField, Segmented, Select,
  Slider, StateSelect, StrengthField, Switch, Tabs, TextArea, TextAreaField, TextField, Thumb, Toaster, Tooltip, UploadButton,
  VersionStrip, createToaster, type GenerateValues,
} from '.';
import { moved } from './organisms/Columns';

let root: Root | undefined;
let box: HTMLElement;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function mount(node: ReactNode) {
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  act(() => root!.render(node));
}

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const click = (q: string) => act(() => $(q).click());
const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });
function type(q: string, value: string) {
  const el = $<HTMLInputElement>(q);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  act(() => { el.dispatchEvent(new Event('input', { bubbles: true })); });
}

const none = () => {};
const two = [{ id: 'qwen', name: 'Q' }, { id: 'pimage', name: 'P' }];
const states = [{ id: 's1', n: 'At home' }, { id: 's2', n: 'Rain' }];
const values: GenerateValues = { model: 'qwen', mp: 1, seed: 7, random: false, layout: 'single', lifelike: true, faces: true, control: 1, loras: {} };

const h = { 'data-hook': 'x' };
const PARTS: [string, ReactNode][] = [
  ['Icon', <Icon name="x" {...h} />],
  ['Button', <Button {...h}>b</Button>],
  ['IconButton', <IconButton icon="x" label="l" {...h} />],
  ['Tooltip', <Tooltip text="t" {...h}><button type="button">b</button></Tooltip>],
  ['Input', <Input {...h} />],
  ['TextArea', <TextArea {...h} />],
  ['FileInput', <FileInput onFiles={none} {...h} />],
  ['Select', <Select options={[]} value={null} onChange={none} {...h} />],
  ['Checkbox', <Checkbox checked onChange={none} {...h} />],
  ['Switch', <Switch checked onChange={none} aria-label="s" {...h} />],
  ['Slider', <Slider label="s" value={1} onChange={none} min={0} max={2} step={1} {...h} />],
  ['Badge', <Badge {...h} />],
  ['ProgressBar', <ProgressBar says="s" progress={0.5} {...h} />],
  ['Thumb', <Thumb {...h} />],
  ['Dialog', <Dialog open onClose={none} {...h}>d</Dialog>],
  ['Popover', <Popover label="p" open trigger={<Button>t</Button>} {...h}>p</Popover>],
  ['Tabs', <Tabs label="t" tabs={[{ id: 'a', label: 'A' }]} value="a" onChange={none} {...h} />],
  ['Toaster', <Toaster queue={createToaster()} {...h} />],
  ['Field', <Field label="l" {...h}><Input /></Field>],
  ['Fact', <Fact label="l" {...h} />],
  ['SectionHeader', <SectionHeader title="t" {...h} />],
  ['TextField', <TextField label="l" value="" onChange={none} {...h} />],
  ['TextAreaField', <TextAreaField label="l" value="" onChange={none} {...h} />],
  ['NumberField', <NumberField label="l" unit="cm" value={1} onChange={none} {...h} />],
  ['CheckField', <CheckField label="l" checked onChange={none} {...h} />],
  ['Collapsible', <Collapsible label="l" {...h}>c</Collapsible>],
  ['ConfirmDialog', <ConfirmDialog open title="t" action="a" onConfirm={none} onCancel={none} {...h} />],
  ['SeedField', <SeedField value={1} tip="" random={false} onChange={none} onRandom={none} {...h} />],
  ['ModelSelect', <ModelSelect models={two} value="qwen" onChange={none} {...h} />],
  ['MegapixelSelect', <MegapixelSelect model="qwen" size={[64, 64]} value={1} onChange={none} {...h} />],
  ['StateSelect', <StateSelect name="n" states={states} value="s1" onChange={none} {...h} />],
  ['Segmented', <Segmented label="l" segments={[]} onChange={none} {...h} />],
  ['UploadButton', <UploadButton label="u" onFiles={none} {...h} />],
  ['AssetTile', <AssetTile asset={{ id: 'a', name: 'n' }} {...h} />],
  ['AddTile', <AddTile label="l" onClick={none} {...h} />],
  ['VersionStrip', <VersionStrip images={['a', 'b']} current={0} onUse={none} onDelete={none} {...h} />],
  ['ReferenceItem', <ReferenceItem item={{ id: 'a', name: 'n' }} onOpen={none} onRemove={none} {...h} />],
  ['NumberSlider', <NumberSlider label="l" value={1} onChange={none} min={0} max={2} step={1} {...h} />],
  ['StrengthField', <StrengthField value={1} onChange={none} {...h} />],
  ['LoraList', <LoraList loras={[]} choices={[]} onChange={none} onAdd={none} onRemove={none} {...h} />],
  ['FloatingPanel', <FloatingPanel label="l" {...h}>p</FloatingPanel>],
  ['AssetGrid', <AssetGrid {...h} />],
  ['AssetPicker', <AssetPicker assets={[]} onPick={none} {...h} />],
  ['PicturePicker', <PicturePicker label="Pictures" groups={[{ pictures: [], chosen: [], onPick: none }]} {...h} />],
  ['ReferenceList', <ReferenceList title="t" items={[]} adding={false} onToggleAdd={none} onOpen={none} onRemove={none} {...h} />],
  ['PictureStage', <PictureStage {...h} />],
  ['CameraPanel', <CameraPanel lens={35} onLens={none} looking={false} onBack={none} onPut={none} onReset={none} {...h} />],
  ['GeneratePanel', <GeneratePanel type="Frame" models={two} size={[64, 64]} values={values} onGenerate={none} {...h} />],
];

test.each(PARTS)('%s passes data-* on', (_name, node) => {
  mount(node);
  expect($('[data-hook=x]')).not.toBeNull();
});

test('a button is a button that keeps its data hooks', () => {
  expect(html(<Button variant="go" icon="spark" data-a="gen">Generate picture</Button>)).toMatch(/^<button[^>]+data-a="gen"[^>]*><svg/);
});

test('a counter turns red at the limit', () => {
  expect(html(<TextAreaField label="Script" value="abc" maxLength={3} counter onChange={none} />)).toMatch(/tw:text-bad">3\/3/);
});

test('number fields give a number, or nothing when emptied', () => {
  const seen = vi.fn();
  mount(<NumberField label="Height" unit="cm" value={170} onChange={seen} inline />);
  type('input', '180');
  type('input', '');
  expect(seen.mock.calls).toEqual([[180], ['']]);
});

test('arrow keys move through tabs and go no further', async () => {
  const outside = vi.fn();
  document.addEventListener('keydown', outside);
  function Demo() {
    const [value, set] = useState('a');
    return <Tabs label="Role" tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} value={value} onChange={set} />;
  }
  mount(<Demo />);
  $('[role=tab]').focus();
  key($('[role=tab]'), 'ArrowRight');
  expect($('[aria-selected=true]').textContent).toBe('B');
  key($('[aria-selected=true]'), 'ArrowRight');
  expect($('[aria-selected=true]').textContent).toBe('A');
  expect(outside).not.toHaveBeenCalled();
  document.removeEventListener('keydown', outside);
});

test('segments say which one is chosen', () => {
  const seen = vi.fn();
  mount(<Segmented label="Lens" look="lens" value="35" segments={[{ id: '24', label: '24 mm' }, { id: '35', label: '35 mm' }]} onChange={seen} />);
  expect($('[aria-pressed=true]').textContent).toBe('35 mm');
  click('button');
  expect(seen).toHaveBeenLastCalledWith('24');
  click('[aria-pressed=true]');
  expect(seen).toHaveBeenLastCalledWith('35');
  expect($('[aria-pressed=true]').textContent).toBe('35 mm');
});

test('a confirm dialog asks, and answers with one of its two buttons', () => {
  const yes = vi.fn();
  const no = vi.fn();
  mount(<ConfirmDialog open title="Delete Lamp?" action="Delete Lamp" onConfirm={yes} onCancel={no} />);
  expect($('[role=alertdialog]').textContent).toContain('Delete Lamp?');
  click('[data-answer=yes]');
  expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 0]);
  click('[data-answer=no]');
  expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 1]);
});

test('a state select names the asset and gives the state', () => {
  const seen = vi.fn();
  mount(<StateSelect name="Mara" showName value="s1" states={states} onChange={seen} />);
  expect($('[aria-label="State of Mara"]').textContent).toBe('At home');
  click('[aria-label="State of Mara"]');
  click('[data-value=s2]');
  expect(seen).toHaveBeenCalledWith('s2');
});

test('a reference has its state, its note and its way out', () => {
  const items = [{ id: 'a1', name: 'Mara', states, stateId: 's2' }];
  mount(<ReferenceList title="Characters" adding={false} onToggleAdd={none} onOpen={none} onRemove={none} onState={none} onHow={none} items={items} />);
  expect($('[aria-label="Take Mara out of this frame"]')).not.toBeNull();
  expect($('[aria-label="State of Mara"]').textContent).toBe('Rain');
  expect($('[data-how=a1]')).not.toBeNull();
  act(() => root!.render(<ReferenceList title="Characters" onOpen={none} items={items} />));
  for (const x of ['[aria-label="Take Mara out of this frame"]', '[aria-label="State of Mara"]', '[data-how=a1]', '[aria-label="Add to Characters"]']) expect($(x)).toBeNull();
});

test('a seed is taken when the field is left, and only a real one', () => {
  const seen = vi.fn();
  const random = vi.fn();
  mount(<SeedField value={21} random={false} tip="" onChange={seen} onRandom={random} />);
  const leave = () => act(() => { $('input').dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  type('input', '5000000');
  leave();
  type('input', '42');
  key($('input'), 'Enter');
  click('[aria-label="Random seed"]');
  expect(seen.mock.calls).toEqual([[42]]);
  expect(random).toHaveBeenCalledWith(true);
});

test('the seed stays until the dice is on, then each picture gets a new one', async () => {
  const made = vi.fn();
  mount(<GeneratePanel type="Frame" models={[{ id: 'qwen', name: 'Qwen' }]} size={[16, 9]} values={values} onGenerate={made} />);
  const seeds = () => made.mock.calls.map(([v]) => (v as GenerateValues).seed);
  const generate = () => act(async () => $<HTMLFormElement>('form').requestSubmit());
    await generate();
    await generate();
    expect(seeds()).toEqual([7, 7]);
    click('[aria-label="Random seed"]');
    await generate();
    await generate();
    expect(new Set(seeds()).size).toBe(3);
    click('[aria-label="Random seed"]');
    await generate();
    expect(seeds().at(-1)).toBe(seeds().at(-2));
});

test('the upload button gives the chosen files', () => {
  const seen = vi.fn();
  mount(<UploadButton label="Upload" onFiles={seen} />);
  const input = $<HTMLInputElement>('input');
  const file = new File(['x'], 'a.png');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  act(() => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(seen).toHaveBeenCalledWith([file]);
});

describe('LoRAs', () => {
  const loras = [
    { name: 'speed.safetensors', label: 'Speed', on: false, strength: 1, role: 'speed' as const },
    { name: 'mine.safetensors', on: true, strength: 0.8, own: true, gone: true },
  ];

  test('each has a switch and a strength; only the own ones can be removed', () => {
    const change = vi.fn();
    const remove = vi.fn();
    mount(<LoraList loras={loras} choices={[]} onChange={change} onAdd={none} onRemove={remove} />);
    click('[aria-label="Use Speed"]');
    expect(change).toHaveBeenLastCalledWith('speed.safetensors', { on: true });
    type('[data-lora="mine.safetensors"] input[type=number]', '1.5');
    expect(change).toHaveBeenLastCalledWith('mine.safetensors', { strength: 1.5 });
    expect(document.querySelectorAll('[aria-label^="Remove "]')).toHaveLength(1);
    click('[aria-label="Remove mine.safetensors"]');
    expect(remove).toHaveBeenCalledWith('mine.safetensors');
    expect($('[data-lora="mine.safetensors"]').textContent).toContain('File is gone');
    expect($('[data-lora="speed.safetensors"]').textContent).toContain('The picture takes much longer');
  });
});

describe('the generate panel', () => {
  const panel = (more: object = {}) => (
    <GeneratePanel type="Character" models={two} size={[1344, 768]} values={values} onGenerate={none} {...more} />
  );

  test('shows the knobs of its type', () => {
    mount(panel());
    for (const hook of ['data-layout', 'data-creal', 'data-faces', 'data-seed', 'data-advanced']) expect($(`[${hook}]`), hook).not.toBeNull();
    act(() => root!.render(<GeneratePanel key="bg" type="Background" models={two} size={[64, 64]} values={values} onGenerate={none} />));
    expect($('[data-layout]')).toBeNull();
    expect($('[data-faces]')).toBeNull();
    expect($('[data-creal]')).not.toBeNull();
  });

  test('gives its values to the button, and the advanced ones live behind one', () => {
    const made = vi.fn();
    mount(panel({ type: 'Frame', onGenerate: made, values: { ...values, loras: { qwen: [{ name: 'a', on: true, strength: 1 }] } } }));
    expect($('[data-lora]')).toBeNull();
    click('[data-advanced]');
    expect($('[data-control]').title).toBe('It cannot follow the figures');
    click('[aria-label="Use a"]');
    click('[data-a=gen]');
    return vi.waitFor(() => expect(made).toHaveBeenCalledWith({ ...values, loras: { qwen: [{ name: 'a', on: false, strength: 1 }] } }));
  });
});

describe('pickers', () => {
  test('nothing to choose shows nothing', () => {
    expect(html(<ModelSelect models={[two[0]!]} value="qwen" onChange={none} />)).toBe('');
    expect(html(<VersionStrip images={['a']} current={0} onUse={none} onDelete={none} />)).toBe('');
  });

  test('a model that cannot paint that large shows its largest size', () => {
    expect(html(<MegapixelSelect model="qwen" size={[1344, 768]} value={4} onChange={none} />)).toContain('2 MP');
  });
});

test('a divider changes only the two columns beside it, and keeps both wide enough', () => {
  expect(moved([600, 300, 300], 0, 50)).toEqual([650, 250, 300]);
  expect(moved([600, 300, 300], 1, -500)).toEqual([600, 200, 400]);
  expect(moved([600, 300, 300], 0, 500)).toEqual([700, 200, 300]);
});
