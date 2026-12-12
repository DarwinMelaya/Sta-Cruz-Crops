import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "theme";
const listeners = new Set<() => void>();

const read = (): Theme => {
  const saved = localStorage.getItem(KEY);
  if (saved === "light" || saved === "dark") return saved;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export const applyTheme = (t: Theme) => document.documentElement.classList.toggle("dark", t === "dark");

export const setTheme = (t: Theme) => {
  localStorage.setItem(KEY, t);
  applyTheme(t);
  listeners.forEach((l) => l());
};

export const useTheme = (): Theme =>
  useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
  );

// Called once at startup; index.html applies the same rule earlier to avoid a flash.
export const initTheme = () => applyTheme(read());
