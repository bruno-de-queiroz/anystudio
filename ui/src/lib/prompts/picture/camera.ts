import type { FrameInput } from './types';

const sentences = (text: string): string[] => text.split(/(?<=[.!?\n])\s+/);

export function sideOf(f: Pick<FrameInput, 'ask' | 'ownCharacters' | 'free' | 'cam'>, name: string, turn?: number): 'front' | 'side' | 'back' {
  const has = (x: string, n: string) => x.toLowerCase().includes(n.toLowerCase());
  const said = sentences(f.ask || '');
  const mine = (f.ownCharacters.length < 2
    ? said
    : said.filter((x) => has(x, name) && !f.ownCharacters.some((n) => n !== name && has(x, n)))
  ).join(' ');
  if (turn === undefined || f.free) {
    if (/\b(from behind|from the back|back view|facing away|backs? (is |are )?(turned )?(to|toward|towards) (the camera|us|the viewer))\b/i.test(mine)) return 'back';
    if (/\b(in profile|from the side|side view)\b/i.test(mine)) return 'side';
    if (/\b(fac(es|ing) (the camera|us|the viewer)|from the front|front view)\b/i.test(mine)) return 'front';
  }
  const facing = turn ?? 0;
  const d = Math.abs((((f.cam.yaw - facing) % 360) + 540) % 360 - 180);
  if (d >= 120) return 'back';
  if (d >= 60) return 'side';
  return 'front';
}
