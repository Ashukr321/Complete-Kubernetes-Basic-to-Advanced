// Client-safe language constants (content.ts imports node:fs).
export const LANGS = ["en", "hinglish", "hi"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_LABELS: Record<Lang, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "हिंदी",
};
