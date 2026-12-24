import type { LoraSetting } from '../../model/schema';

export const H3 = { id: 'h3', name: 'MiniMax H3' };
export const SPEED_LORA = 'minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors';
const USUAL: LoraSetting = { name: SPEED_LORA, on: true, strength: 1 };

export function shownLoras(kept: LoraSetting[], draft: boolean): LoraSetting[] {
  const own = kept.filter((l) => l.name !== SPEED_LORA);
  return draft ? [kept.find((l) => l.name === SPEED_LORA) ?? USUAL, ...own] : own;
}

export function keptLoras(shown: LoraSetting[], before: LoraSetting[], draft: boolean): LoraSetting[] {
  const speed = draft ? [] : before.filter((l) => l.name === SPEED_LORA);
  return [...speed, ...shown];
}
