/* Making canvases. All drawing of the stage goes through here */
export function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function context2d(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const g = canvas.getContext('2d', options);
  if (!g) throw new Error('This browser cannot draw on a canvas.');
  return g;
}

/** A canvas with its context. */
export function layer(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = newCanvas(width, height);
  return [canvas, context2d(canvas)];
}
