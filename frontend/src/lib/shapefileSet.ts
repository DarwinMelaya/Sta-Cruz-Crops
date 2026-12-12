// A parcel dataset = two shapefile layers (Brgys + Crops), named "<Municipality>_<Layer>.<ext>".
export const LAYERS = ["Brgys", "Crops"] as const;
export const REQUIRED_EXT = ["shp", "shx", "dbf", "prj"] as const; // must match add_parcel_dataset in the DB
export const OPTIONAL_EXT = ["cpg", "qmd"] as const;
export const ALL_EXT = [...REQUIRED_EXT, ...OPTIONAL_EXT];

export type Layer = (typeof LAYERS)[number];

export interface PickedFile { file: File; municipality: string; layer: Layer; ext: string }

const NAME = /^(.+)_(Brgys|Crops)\.(shp|shx|dbf|prj|cpg|qmd)$/i;

export const keyOf = (layer: string, ext: string) => `${layer}.${ext}`;

export const classify = (files: File[]): { picked: PickedFile[]; rejected: string[] } => {
  const picked: PickedFile[] = [];
  const rejected: string[] = [];
  for (const file of files) {
    const m = NAME.exec(file.name);
    if (!m) { rejected.push(file.name); continue; }
    const layer = LAYERS.find((l) => l.toLowerCase() === m[2].toLowerCase())!;
    picked.push({ file, municipality: m[1], layer, ext: m[3].toLowerCase() });
  }
  return { picked, rejected };
};

export const analyse = (picked: Map<string, PickedFile>) => {
  const municipalities = [...new Set([...picked.values()].map((p) => p.municipality))];
  const missing = LAYERS.flatMap((l) => REQUIRED_EXT.filter((e) => !picked.has(keyOf(l, e))).map((e) => keyOf(l, e)));
  return {
    municipality: municipalities.length === 1 ? municipalities[0] : null,
    mixed: municipalities.length > 1,
    missing,
    complete: municipalities.length === 1 && missing.length === 0,
  };
};

// Every .shp starts with big-endian file code 9994.
export const isShapefile = async (file: File) =>
  new DataView(await file.slice(0, 4).arrayBuffer()).getInt32(0, false) === 9994;

export const toBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(",")[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
