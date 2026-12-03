"use client";

import { Languages } from "lucide-react";
import { LANGS, LANG_LABELS } from "@/lib/content-langs";
import { setLang, useLang } from "./prefs";

export default function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const lang = useLang();
  return (
    <div
      role="radiogroup"
      aria-label="Reading language"
      className="inline-flex items-center gap-0.5 rounded-lg border border-neutral-200 p-0.5 text-xs dark:border-neutral-800"
    >
      {!compact && <Languages className="mx-1.5 size-3.5 text-neutral-500" aria-hidden />}
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-md px-2 py-1 font-medium transition-colors ${
            lang === l
              ? "bg-accent text-white"
              : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          }`}
        >
          {compact && l === "hinglish" ? "HG" : compact && l === "en" ? "EN" : LANG_LABELS[l]}
        </button>
      ))}
    </div>
  );
}
