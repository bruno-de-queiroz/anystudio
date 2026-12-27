import { lensOf } from '../lib/poses';
import type { Cam } from '../stage/scene';

type Box = [number, number, number, number];

function loaded(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

function blobOf(draw: CanvasImageSource, x: number, y: number, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(draw, x, y, width, height, 0, 0, width, height);
  return new Promise((done, failed) => canvas.toBlob((b) => (b ? done(b) : failed(new Error('The picture could not be saved.'))), 'image/png'));
}

function pixelsOf(image: HTMLImageElement, w: number, h: number): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.drawImage(image, 0, 0);
  return g.getImageData(0, 0, w, h);
}

const ABOVE = 768; // pixels
const ROUND_IT = 1.25; // so much more of the floor than what lies there

export interface Media {
  size(url: string): Promise<[number, number]>;
  crop(url: string, box: Box): Promise<Blob>;
  above(url: string, box: Box, cam: Cam): Promise<Blob>;
  frameAt(url: string, seconds: number): Promise<Blob>;
}

export const browserMedia: Media = {
  async size(url) {
    const image = await loaded(url);
    return [image.naturalWidth, image.naturalHeight];
  },
  async crop(url, [bx, by, bw, bh]) {
    const image = await loaded(url);
    const { naturalWidth: w, naturalHeight: h } = image;
    const margin = 0.03;
    const x = Math.max(0, bx - margin) * w;
    const y = Math.max(0, by - margin) * h;
    return blobOf(image, x, y, Math.min(1, bx + bw + margin) * w - x, Math.min(1, by + bh + margin) * h - y);
  },
  /** What lies on the floor there, from straight above. */
  async above(url, [bx, by, bw, bh], cam) {
    const image = await loaded(url);
    const { naturalWidth: w, naturalHeight: h } = image;
    const { data } = pixelsOf(image, w, h);
    const lens = lensOf(cam, w, h);
    const edge = [[bx, by + bh / 2], [bx + bw, by + bh / 2], [bx + bw / 2, by], [bx + bw / 2, by + bh]].map(([x, y]) => lens.toFloor(x! * w, y! * h));
    if (!edge.every((p) => p)) return this.crop(url, [bx, by, bw, bh]);
    const [xs, zs] = [0, 1].map((i) => edge.map((p) => p![i]!)) as [number[], number[]];
    const [left, right, back, front] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const size = Math.max(right - left, front - back) * ROUND_IT;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = ABOVE;
    const g = canvas.getContext('2d')!;
    const out = g.createImageData(ABOVE, ABOVE);
    for (let i = 0; i < ABOVE ** 2; i++) {
      const [x, z] = [i % ABOVE, Math.floor(i / ABOVE)].map((v) => ((v + 0.5) / ABOVE - 0.5) * size) as [number, number];
      const [u, v, far] = lens.toScreen([(left + right) / 2 + x, 0, (back + front) / 2 + z]);
      const at = far > 0 && u >= 0 && v >= 0 && u < w && v < h ? (Math.floor(v) * w + Math.floor(u)) * 4 : -1;
      out.data.set(at < 0 ? [128, 128, 128, 255] : data.subarray(at, at + 4), i * 4);
    }
    g.putImageData(out, 0, 0);
    return blobOf(canvas, 0, 0, ABOVE, ABOVE);
  },
  async frameAt(url, seconds) {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    const on = (event: string) =>
      new Promise((done, failed) => {
        video.addEventListener(event, done, { once: true });
        video.addEventListener('error', () => failed(new Error('The clip could not be opened.')), { once: true });
        setTimeout(() => failed(new Error('The clip took too long to open.')), 20000);
      });
    await on('loadeddata');
    const at = Math.max(0, Math.min(Math.round(seconds * 24), Math.round(video.duration * 24) - 1));
    const there = on('seeked');
    video.currentTime = (at + 0.5) / 24;
    await there;
    return blobOf(video, 0, 0, video.videoWidth, video.videoHeight);
  },
};
