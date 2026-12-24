/** What the browser does with pictures and clips: cut a part out, take a frame of a video. */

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

export interface Media {
  size(url: string): Promise<[number, number]>;
  /** `box` is x, y, width, height, each 0 to 1; a little around it is kept. */
  crop(url: string, box: [number, number, number, number]): Promise<Blob>;
  /** The picture of a video at this second, or its last one. */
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
