/* what the recorded texts of the old app say now: a prop sheet has two views at an angle, and every picture of an asset is told the style of the film */
export const sinceThen = (text: string, t?: string, style?: string): string => {
  const now = text.replace('in two other positions or forms that such an object has in daily use, for example open, folded or lying down.', 'unchanged, seen at an angle: from its front left corner and from its front right corner, both a little from above.');
  const added = style?.trim().replace(/[.\s]*$/, '.');
  if (!added || now.includes(added)) return now;
  return t === 'Background' ? `${now} ${added}` : now.replace(/Keep the art style of <image\d>\./, `$& ${added}`);
};
