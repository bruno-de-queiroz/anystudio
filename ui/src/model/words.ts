import type { OldWords } from './old';

export function wearOf(t: string, a: OldWords): string {
  return t === 'Prop' ? '' : (a.wear ?? a.made?.wear ?? '').trim();
}

export function words(t: string, a: OldWords): { look?: string; wear?: string; oldLook?: string } {
  if (a.wear != null) return { look: a.look, wear: a.wear };
  const wear = t === 'Prop' ? undefined : a.made?.wear;
  if (!wear) return { look: a.look };
  // an old background without its own clothes field was described by what it was made from
  if (t !== 'Background') return { look: a.look, wear };
  const look = a.made?.look ?? '';
  return { look, wear, ...(a.look && a.look !== look && { oldLook: a.look }) };
}
