export const TONE_PRESETS = ["Founder", "Hype", "Technical", "Storytelling"] as const;
export type TonePreset = (typeof TONE_PRESETS)[number];

export const SECTION_TARGETS = ["longFormPost", "shortPosts", "hooks", "titles", "ctas"] as const;
export type SectionTarget = (typeof SECTION_TARGETS)[number];

export type GenerationResult = {
  longFormPost: string;
  shortPosts: string[];
  hooks: string[];
  titles: string[];
  ctas: string[];
};

export const MAX_IDEA_LENGTH = 800;
export const MAX_AUDIENCE_LENGTH = 240;
export const MAX_TONE_LENGTH = 180;

export const DEDUPE_TTL_MS = 10 * 60 * 1000;
export const COOLDOWN_MS = 4000;

export const PRESET_GUIDANCE: Record<TonePreset, string> = {
  Founder:
    "Write like a founder operator: clear vision, practical lessons, calm confidence, and outcomes over hype.",
  Hype: "Write high-energy, bold, punchy, and social-native while staying credible and specific.",
  Technical:
    "Write with technical precision, concrete mechanics, and implementation details while remaining readable.",
  Storytelling:
    "Write narrative-first with vivid scenes, tension, and payoff, while preserving actionable takeaways.",
};

export function estimateTokensFromText(...parts: string[]): number {
  const chars = parts.join(" ").trim().length;
  return Math.max(1, Math.ceil(chars / 4));
}

export function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}
