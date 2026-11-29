export const XP_ANIM_MS_PER_LEVEL = 100;

export function playerXpAnimationDuration(level) {
  return Math.max(0, Number(level) || 0) * XP_ANIM_MS_PER_LEVEL;
}
