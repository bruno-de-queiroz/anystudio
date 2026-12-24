/** Keeps a value between low and high. */
export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** Degrees times this are radians. */
export const DEG = Math.PI / 180;
