/** A store with no dependency: a context holds it for good, components subscribe to parts of it. */
import { useRef, useSyncExternalStore } from 'react';
import { shallow, type Equal } from './equal';

export interface ReadStore<S> {
  get(): S;
  subscribe(listener: () => void): () => void;
}

export interface Store<S> extends ReadStore<S> {
  set(change: Partial<S> | ((now: S) => Partial<S>)): void;
}

export function createStore<S extends object>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(change) {
      const part = typeof change === 'function' ? change(state) : change;
      const keys = Object.keys(part) as (keyof S)[];
      if (keys.every((k) => Object.is(part[k], state[k]))) return;
      state = { ...state, ...part };
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Draws again only when the selected value differs. A selector may build a new list or object each time. */
export function useStoreValue<S, T>(store: ReadStore<S>, selector: (s: S) => T, equal: Equal<T> = shallow): T {
  const last = useRef<{ state: S; selector: (s: S) => T; value: T } | null>(null);
  const read = () => {
    const state = store.get();
    const had = last.current;
    if (had && had.state === state && had.selector === selector) return had.value;
    const next = selector(state);
    const value = had && equal(had.value, next) ? had.value : next;
    last.current = { state, selector, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, read, read);
}
