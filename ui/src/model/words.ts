/** How format 1 reads the clothes and the description of an asset. Kept the same as in app.js. */
import type { OldWords } from './old';

/** Clothes of a character, light and weather of a place. A prop has none. */
export function wearOf(t: string, a: OldWords): string {
  return t === 'Prop' ? '' : (a.wear ?? a.made?.wear ?? '').trim();
}

/** look and wear as a state keeps them. `oldLook` is a written text that format 1 no longer read. */
export function words(t: string, a: OldWords): { look?: string; wear?: string; oldLook?: string } {
  if (a.wear != null) return { look: a.look, wear: a.wear };
  const wear = t === 'Prop' ? undefined : a.made?.wear;
  if (!wear) return { look: a.look };
  // an old background without its own clothes field was described by what it was made from
  if (t !== 'Background') return { look: a.look, wear };
  const look = a.made?.look ?? '';
  return { look, wear, ...(a.look && a.look !== look && { oldLook: a.look }) };
}
