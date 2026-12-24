/** The number that paints a picture: six digits at most. */
export const MAX_SEED = 999999;
export const isSeed = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_SEED;
export const newSeed = () => Math.floor(Math.random() * (MAX_SEED + 1));
