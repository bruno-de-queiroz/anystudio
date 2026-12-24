/** The page on a server in memory, for the tests of the shell. Call usePage() once in a test file. */
import { createMemoryHistory } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { collect, upload } from '../api';
import { todoPrompts, todoStage, type Prompts } from '../make/tools';
import { createAppRouter } from '../routes';
import { createFinish, serverBackend } from '../state';
import { fakeServer, type FakeServer } from '../state/fake-server';
import { testFilm } from '../state/test-film';
import { App, createQueryClient } from './App';
import { Layout } from './Layout';

export let server: FakeServer;
let root: Root;
export let router: ReturnType<typeof createAppRouter>;

export const stored = new Map<string, string>();
const storage = {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  removeItem: (k: string) => void stored.delete(k),
};

export const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
export const text = () => document.body.textContent;
export const settle = (ms = 30) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
/** Waits, with React drawing, until the check passes. */
export async function until(check: () => void, ms = 4000) {
  const end = Date.now() + ms;
  for (;;) {
    await settle(20);
    try {
      return check();
    } catch (e) {
      if (Date.now() > end) throw e;
    }
  }
}
export async function click(q: string) {
  await until(() => expect($(q)).not.toBeNull());
  await act(async () => $<HTMLElement>(q).click());
  await settle();
}
export async function type(q: string, value: string) {
  await until(() => expect($(q)).not.toBeNull());
  const el = $<HTMLTextAreaElement>(q);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
export const press = (on: Element, key: string, shiftKey = false) =>
  act(async () => void on.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, shiftKey, bubbles: true })));
export const go = async (to: string) => {
  await act(async () => router.history.push(to));
  await settle();
};
export const title = () => $('[data-title]')?.textContent;
export const name = () => $('[data-a=films]').textContent;

export async function start(path = '/', films: Record<string, object> = { one: { ...testFilm(), name: 'One' } }, prompts: Prompts = todoPrompts) {
  server = fakeServer(films);
  router = createAppRouter(Layout, createMemoryHistory({ initialEntries: [path] }));
  const finish = createFinish({ collect, upload, stage: todoStage, look: () => {} });
  root = createRoot(document.body.appendChild(document.createElement('div')));
  const props = { router, finish, prompts, storage, stage: todoStage, backend: serverBackend('me'), queries: createQueryClient() };
  await act(async () => root.render(<App {...props} />));
  await settle();
}

export function usePage() {
  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    stored.clear();
    localStorage.clear();
    history.replaceState(null, '', '/');
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });
}
