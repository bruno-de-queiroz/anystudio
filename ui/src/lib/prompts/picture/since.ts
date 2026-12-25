/* what the recorded texts of the old app say now: a prop sheet has two views at an angle, and a prop is told the style of the film */
export const sinceThen = (text: string, t?: string, style?: string): string => {
  const now = text.replace('in two other positions or forms that such an object has in daily use, for example open, folded or lying down.', 'unchanged, seen at an angle: from its front left corner and from its front right corner, both a little from above.');
  return t === 'Prop' && style?.trim() ? now.replace('Keep the art style of <image1>.', `Keep the art style of <image1>. ${style.trim().replace(/[.\s]*$/, '.')}`) : now;
};
