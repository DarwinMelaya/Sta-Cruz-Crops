export const CLASS_COLORS: Record<string, string> = {
  "Dense Rice": "#22c55e",
  "Sparse Vegetation": "#facc15",
  "Bare Land": "#f97316",
};
export const NO_DATA = "No data";
export const classColor = (c: string) => CLASS_COLORS[c] ?? "#94a3b8";
export const ACCENT = "#2ea44f";
export const SELECTED = "#0091E4";
