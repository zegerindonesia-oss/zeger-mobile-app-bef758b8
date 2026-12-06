export function normalizeReferralConfig(value: unknown): { reward_points: number; code_prefix: string } {
  const config = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    reward_points: typeof config.reward_points === 'number' && Number.isInteger(config.reward_points) && config.reward_points >= 0 ? config.reward_points : 0,
    code_prefix: typeof config.code_prefix === 'string' ? config.code_prefix : 'ZG-',
  };
}