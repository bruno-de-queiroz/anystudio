export type Equal<T> = (a: T, b: T) => boolean;

const plain = (v: unknown): v is Record<string, unknown> =>
  Array.isArray(v) || (!!v && Object.getPrototypeOf(v) === Object.prototype);

/** Same value, or a list or plain object with the same values one level down. */
export function shallow<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (!plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && Object.is(a[k], b[k]));
}
