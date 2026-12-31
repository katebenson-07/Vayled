export type AppThemeKey = "classic" | "modern" | "soft" | "sage" | "navy";

/** Swatches are just for the picker preview; the real colors live in globals.css. */
export const APP_THEMES: { key: AppThemeKey; label: string; swatches: [string, string, string] }[] = [
  { key: "classic", label: "Classic wine", swatches: ["#F8F9FA", "#E8DFD8", "#4D0E12"] },
  { key: "modern", label: "Modern black", swatches: ["#FFFFFF", "#F1F1EF", "#111111"] },
  { key: "soft", label: "Soft rose", swatches: ["#FBF6F2", "#F0E3DA", "#8B4F52"] },
  { key: "sage", label: "Sage", swatches: ["#F7F8F4", "#E3E8DF", "#3F5B4B"] },
  { key: "navy", label: "Navy", swatches: ["#F7F9FC", "#E2E8F0", "#1F3A5F"] },
];

export const THEME_STORAGE_KEY = "vayled_theme";

export function isThemeKey(v: unknown): v is AppThemeKey {
  return typeof v === "string" && APP_THEMES.some((t) => t.key === v);
}

/** Applies a theme to the page right now and remembers it on this device. */
export function applyTheme(key: AppThemeKey) {
  document.documentElement.setAttribute("data-theme", key);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, key);
  } catch {}
}
