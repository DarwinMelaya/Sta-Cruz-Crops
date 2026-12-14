// Helpers for NDVI GeoTIFF uploads.
export interface NdviPick { file: File; date: string }

export const today = () => new Date().toISOString().slice(0, 10);

// Sentinel-2 style names carry the capture date, e.g. Aturan_Farm_S2Image_20260824.tif.
export const dateFromName = (name: string) => {
  const m = /(20\d{2})-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\d|3[01])/.exec(name);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
};

// Classic TIFF starts II*\0 or MM\0*, BigTIFF II+\0 or MM\0+.
export const isTiff = async (file: File) => {
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const ii = b[0] === 0x49 && b[1] === 0x49, mm = b[0] === 0x4d && b[1] === 0x4d;
  return (ii && b[3] === 0 && (b[2] === 42 || b[2] === 43)) || (mm && b[2] === 0 && (b[3] === 42 || b[3] === 43));
};

/** Every file has a past date and no two files share one. */
export const ndviValid = (items: NdviPick[]) =>
  items.every((n) => n.date && n.date <= today() && items.filter((m) => m.date === n.date).length === 1);
