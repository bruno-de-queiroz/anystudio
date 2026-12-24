/* Words that depend on how far somebody is turned from the camera: front, a little, side, more, back. */
export const byAngle = <T>(turnDeg: number, words: [T, T, T, T, T]): T => words[turnDeg < 25 ? 0 : turnDeg < 65 ? 1 : turnDeg < 115 ? 2 : turnDeg < 155 ? 3 : 4];
