/* A short number for a text: names files and tells whether something changed. Same as the old app */
export function hash(s: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of s) {
    const k = c.codePointAt(0)!;
    a = Math.imul(a ^ k, 2654435761);
    b = Math.imul(b ^ k, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
