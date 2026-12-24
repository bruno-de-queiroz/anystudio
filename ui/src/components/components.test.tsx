// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import {
  Button, ConfirmDialog, ICONS, MegapixelSelect, ModelSelect, NumberField, ReferenceList, SeedField, Segmented,
  StateSelect, Tabs, TextArea, Toast, UploadButton, VersionStrip, sizeAt,
} from '.';

let root: Root | undefined;
let box: HTMLElement;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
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

const $ = <T extends HTMLElement = HTMLElement>(q: string) => box.querySelector<T>(q)!;
const click = (q: string) => act(() => $(q).click());
const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });
function type(q: string, value: string) {
  const el = $<HTMLInputElement>(q);
  // React only sees a value that was set past its own setter
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  act(() => { el.dispatchEvent(new Event('input', { bubbles: true })); });
}

test('icons are the same paths as in app.js', () => {
  const app = readFileSync('../app/app.js', 'utf8');
  const at = app.indexOf('const IC={');
  const old = new Function(`return ${app.slice(at + 'const IC='.length, app.indexOf('};', at) + 1)}`)();
  expect(ICONS).toEqual(old);
});

test('a button keeps the class names and data hooks of the app', () => {
  expect(html(<Button variant="go" icon="spark" data-a="gen">Generate picture</Button>)).toMatch(
    /^<button type="button" class="go it" data-a="gen"><svg class="i"/,
  );
});

test('a counter turns red at the limit', () => {
  const full = html(<TextArea label="Script" value="abc" maxLength={3} counter onChange={() => {}} />);
  expect(full).toContain('class="bad">3/3');
});

test('number fields give a number, or nothing when emptied', () => {
  const seen = vi.fn();
  mount(<NumberField label="Height" unit="cm" value={170} onChange={seen} inline />);
  type('input', '180');
  type('input', '');
  expect(seen.mock.calls).toEqual([[180], ['']]);
});

test('arrow keys move through tabs and go no further', () => {
  const outside = vi.fn();
  document.addEventListener('keydown', outside);
  function Demo() {
    const [value, set] = useState('a');
    return <Tabs label="Role" tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} value={value} onChange={set} />;
  }
  mount(<Demo />);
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
  expect(seen).toHaveBeenCalledWith('24');
});

test('a confirm dialog asks, and answers with one of its two buttons', () => {
  const yes = vi.fn();
  const no = vi.fn();
  mount(<ConfirmDialog open title="Delete Lamp?" action="Delete Lamp" onConfirm={yes} onCancel={no} />);
  expect($<HTMLDialogElement>('dialog').open).toBe(true);
  click('.row.end button:last-child');
  click('.row.end button:first-child');
  expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 1]);
});

test('a state select names the asset and gives the state', () => {
  const seen = vi.fn();
  mount(<StateSelect name="Mara" showName value="s1" states={[{ id: 's1', n: 'At home' }, { id: 's2', n: 'Rain' }]} onChange={seen} />);
  const select = $<HTMLSelectElement>('select');
  expect(select.getAttribute('aria-label')).toBe('State of Mara');
  act(() => { select.value = 's2'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(seen).toHaveBeenCalledWith('s2');
});

test('a reference has its state, its note and its way out', () => {
  const out = vi.fn();
  const view = (fixed: boolean) =>
    html(
      <ReferenceList title="Characters" adding={false} onToggleAdd={() => {}} onOpen={() => {}} onRemove={out} onState={() => {}} onHow={() => {}}
        items={[{ id: 'a1', name: 'Mara', states: [{ id: 's1', n: 'One' }, { id: 's2', n: 'Two' }], stateId: 's2', fixed }]} />,
    );
  expect(view(false)).toContain('aria-label="Take Mara out of this frame"');
  expect(view(false)).toContain('<option value="s2" selected="">Two</option>');
  expect(view(true)).not.toContain('Take Mara out');
});

test('a seed is taken when the field is left, and only a real one', () => {
  const seen = vi.fn();
  const roll = vi.fn();
  mount(<SeedField value={21} tip="" onChange={seen} onRoll={roll} />);
  const leave = () => act(() => { $('input').dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  type('input', '5000000');
  leave();
  type('input', '42');
  key($('input'), 'Enter');
  click('.ib');
  expect(seen.mock.calls).toEqual([[42]]);
  expect(roll).toHaveBeenCalled();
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

describe('pickers', () => {
  test('nothing to choose shows nothing', () => {
    expect(html(<ModelSelect models={[{ id: 'qwen', name: 'Q' }]} value="qwen" onChange={() => {}} />)).toBe('');
    expect(html(<VersionStrip images={['a']} current={0} onUse={() => {}} onDelete={() => {}} />)).toBe('');
    expect(html(<Toast />)).toBe('<div id="note" role="status" hidden=""></div>');
  });

  test('sizes are the same as in app.js', () => {
    expect(sizeAt([1344, 768], 1)).toEqual([1344, 768]);
    expect(sizeAt([1344, 768], 2)).toEqual([1856, 1056]);
    // a model that can't paint that large gets its largest
    expect(html(<MegapixelSelect model="qwen" size={[1344, 768]} value={4} onChange={() => {}} />)).toContain('value="2" selected');
  });
});
