/* The one function that writes a clip's request: the same for a preview, a draft and a final clip. */
import { formatAspect, DRAFT_SIZES, cameraWords, dot, noteOf, sharedLines, ownLines } from './common';
import { formatSize } from '../../../model/formats';
import { endOf, followsOf, pinsPreviews, transitionOf } from './frames';
import { firm, facesOf } from './faces';
import { entryState, mainOf, pictureEntries, sentOf, type Entry } from './sources';
import { refDefinitions, tellFrame, type RefParts, type TextCtx } from './text';
import {
  DEFAULT_CTX,
  type Clip,
  type ClipFrame,
  type ClipProject,
  type ClipRequest,
  type ClipSpec,
  type Ctx,
  type Keyframe,
  type PinRef,
  type Quality,
  type Ref,
  type VideoRef,
} from './types';
import { previewFileOf, pvKey, pvCount, baseOf, seedOf, keyOf } from './keys';

/** The text between two frames when H3 goes on without a cut. Not written out. */
export const GO = 'Continues without a cut';

/** Two decimals, as the seconds are written. */
const seconds = (x: number): string => x.toFixed(2);

/** The file of a picture or sound that the clip sends: its main view. */
const fileOfEntry = (e: Entry): string | undefined => mainOf(entryState(e))?.i;

/** The text of one frame in the clip: its time, its lens and its camera, then what happens. */
function frameBody(c: TextCtx, f: ClipFrame, from: number, to: number, videoNo: number, tail: { text: string; len: number } | undefined): string {
  const { p, clip } = c;
  const who = videoNo ? `, exactly as in <Video ${videoNo}>` : '';
  const sentences = [
    dot(f.action),
    dot(f.says),
    dot(f.script),
    tellFrame(c, f),
    ownLines(p, clip, f, 'art'),
    ownLines(p, clip, f, 'photo'),
  ].filter(Boolean);
  const last = tail && tail.text !== GO ? ` In the last ${tail.len} seconds: ${dot(tail.text)}` : '';
  return `From ${seconds(from)} to ${seconds(to)} seconds${who}: ${f.cam.lens} mm lens, ${cameraWords(f.cam, formatAspect(p.film.format))}. ${sentences.join(' ')}${last}`;
}

/** The request of a clip, as the old code made it: the text, the pictures, the sounds and the size. */
export function clipSpec(p: ClipProject, clip: Clip, opts: { quality: Quality; flat?: boolean; ctx?: Ctx }): ClipSpec {
  const { quality, flat = false, ctx = DEFAULT_CTX } = opts;
  const N = followsOf(p, clip, quality, ctx, previewFileOf);
  const pin = pinsPreviews(quality);
  const V = pin ? [] : N;
  const sent = sentOf(p, clip, flat);
  const snd = sent.snd.filter((e) => fileOfEntry(e));
  const used = [...pictureEntries(sent), ...snd];
  const tc: TextCtx = { p, clip, used, ctx };
  const put: PinRef[] = [];
  const kf: Keyframe[] = [];
  const bodies: string[] = [];
  const at: Record<number, [string, string]> = {};
  let t0 = 0;
  clip.forEach((f, i) => {
    const t1 = t0 + f.dur;
    const last = i === clip.length - 1;
    const e = last ? endOf(p, f) : undefined;
    const videoNo = V.indexOf(f) + 1;
    const tail = !last || e?.g ? transitionOf(p, f) : undefined;
    if (videoNo) at[videoNo] = [seconds(t0), seconds(t1)];
    if (pin && N.includes(f)) put.push({ file: previewFileOf(p, f, ctx)!, at: t0 });
    else {
      if (f.img) kf.push({ image: f.img, at: t0 });
      if (e) kf.push({ image: e.i, at: t1 });
    }
    bodies.push(frameBody(tc, f, t0, t1, videoNo, tail));
    t0 = t1;
  });
  const hasRefs = sent.img.length > 0 || snd.length > 0 || V.length > 0;
  const text = hasRefs
    ? referenceText(tc, { img: sent.img, snd, videos: V, at, keyCount: kf.length + put.length }, { kf, put, bodies, clip })
    : noReferenceText(tc, kf, bodies, clip);
  const [w, h] = quality === 'Final' || !ctx.small ? formatSize(p.film.format) : DRAFT_SIZES[p.film.format]!;
  const refs: Ref[] = sent.img.map((pic) => (pic.f.length > 1 ? { grid: pic.f } : pic.f[0]!));
  const videos: VideoRef[] = V.map((f) => ({ file: previewFileOf(p, f, ctx)!, seconds: f.dur }));
  return {
    prompt: text,
    keyframes: kf,
    refs,
    sounds: snd.map((e) => fileOfEntry(e)!),
    seconds: t0,
    width: w,
    height: h,
    ...(quality !== 'Final' && !ctx.small ? { fast: true as const } : {}),
    ...(V.length ? { videos } : {}),
    ...(put.length ? { pins: put } : {}),
  };
}

/* the look and the shot of the whole clip, shared by both texts */
function lookShotSound(p: ClipProject, clip: Clip, bodies: string[]): { look: string; shot: string; sound: string } {
  const look = [sharedLines(p, clip, 'art'), sharedLines(p, clip, 'photo')].filter(Boolean).join(' ');
  const shot = `[Shot 1] One continuous shot with no cut. ${bodies.join(' ')}`;
  const music = [sharedLines(p, clip, 'sound', 'music'), ...clip.map((f) => ownLines(p, clip, f, 'sound', 'music'))].filter(Boolean).join(' ');
  const nonDiegetic = [...new Set(clip.map((f) => dot(noteOf(p, f, 'sound', 'music'))))].filter(Boolean).join(' ');
  const sound = `overall_soundscape: ${music || 'Natural sound of the place.'}\n\nnon_diegetic_music: ${nonDiegetic || 'N/A'}`;
  return { look, shot, sound };
}

/** The text of a clip with references: each picture, sound and preview is defined, then kept. */
function referenceText(
  c: TextCtx,
  parts: RefParts,
  shared: { kf: Keyframe[]; put: PinRef[]; bodies: string[]; clip: Clip },
): string {
  const { look, shot, sound } = lookShotSound(c.p, shared.clip, shared.bodies);
  const { def, ret } = refDefinitions(c, parts);
  const keyed = parts.keyCount > 0;
  const videos = parts.videos.map((_, i) => `<Video ${i + 1}>`).join(' and ');
  const repeats = parts.videos.length ? `${shared.kf.length ? ' and' : ' that'} repeats the action of ${videos}` : '';
  return `subject_definitions:\n${def.join('\n')}\n\nsummary:\n[${keyed ? 'keyframe completion, ' : ''}reference generation] One continuous shot${keyed ? ' that passes through the pinned frames' : ''}${repeats}.\n\nretention_analysis:\n${ret.join('\n')}\n\ndetailed_description:\n${look}\n${shot}\n\n${sound}`;
}

/** The text of a clip without references: the pictures are only keyframes. */
function noReferenceText(c: TextCtx, kf: Keyframe[], bodies: string[], clip: Clip): string {
  const { look, shot, sound } = lookShotSound(c.p, clip, bodies);
  const aligned = kf.length
    ? `How the reference pictures align with the target video — ${kf
        .map((k, i) => `Picture ${i + 1} (from Shot 1) aligns with the ${seconds(k.at)}-second mark of the target video`)
        .join('; ')}.\n\n`
    : '';
  return `${aligned}integrated_multimodal_description: ${look} ${shot}\n\n${sound}`;
}

/**
 * The body of POST /anystudio/clip/{id} for one job. A preview is one frame at the Draft quality, with its own
 * key and seed; a clip uses the film's quality and its key. Faces go with both.
 */
export function clipRequest(p: ClipProject, clip: Clip, kind: 'preview' | 'clip'): ClipRequest {
  const quality: Quality = kind === 'preview' ? 'Draft' : p.film.q;
  const key = kind === 'preview' ? pvKey(p, clip[0]!) : keyOf(p, clip);
  const seed = seedOf(p, clip, key, kind === 'preview' ? pvCount(p, clip[0]!) : baseOf(p, clip));
  const spec = firm(p, clip, clipSpec(p, clip, { quality }));
  return { ...spec, seed, faces: facesOf(p, clip) };
}
