globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

if (globalThis.Element) Element.prototype.scrollTo ??= () => {};
