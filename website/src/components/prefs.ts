"use client";

import { useSyncExternalStore } from "react";
import type { Lang } from "@/lib/content-langs";

const EVENT = "prefs-change";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

export function useLang(): Lang {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.lang as Lang) || "en",
    () => "en",
  );
}

export function setLang(lang: Lang) {
  document.documentElement.dataset.lang = lang;
  try {
    localStorage.setItem("lang", lang);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function useDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => true,
  );
}

export function setDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

const noop = () => () => {};
export function useIsMac(): boolean {
  return useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  );
}
