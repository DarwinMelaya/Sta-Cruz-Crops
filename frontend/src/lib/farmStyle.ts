export const CLASS_COLORS: Record<string, string> = {
  "Dense Rice": "#22c55e",
  "Sparse Vegetation": "#facc15",
  "Bare Land": "#f97316",
};
export const NO_DATA = "No data";
export const classColor = (c: string) => CLASS_COLORS[c] ?? "#94a3b8";
// Brand green. 5:1 against white, so it carries white button text and, as ACCENT_TEXT, text on light surfaces.
export const ACCENT = "#1b7f3a";
// Green for text: dark enough on white, lightened in dark mode (see index.css).
export const ACCENT_TEXT = "var(--accent-text)";
export const SELECTED = "#0091E4";
