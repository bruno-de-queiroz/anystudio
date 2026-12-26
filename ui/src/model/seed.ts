export const MAX_SEED = 999999;
export const isSeed = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_SEED;
export const DEFAULT_SEED = 21;
/** The number everything in a film is made with, until the dice draws another one. */
export const seedOfFilm = ({ seed }: { seed?: number }) => (seed !== undefined && isSeed(seed) ? seed : DEFAULT_SEED);
export const newSeed = () => Math.floor(Math.random() * (MAX_SEED + 1));
/** For a picture that is made again: the number after its last one, so that the same tries give the same pictures. The dice draws one. */
export const seedAfter = (film: { seed?: number; random?: boolean }, last = seedOfFilm(film)) => (film.random ? newSeed() : (last + 1) % (MAX_SEED + 1));
