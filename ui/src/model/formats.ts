/** The picture formats of a film: name and size in pixels, as app.js had them. */
export const FORMATS: Record<string, [name: string, width: number, height: number]> = {
  '16:9': ['Widescreen', 1344, 768],
  '1.85:1': ['Cinema', 1376, 736],
  '2.39:1': ['Scope', 1568, 672],
  '4:3': ['Classic', 1024, 768],
  '1:1': ['Square', 768, 768],
  '4:5': ['Portrait', 768, 960],
  '9:16': ['Vertical', 768, 1344],
};

/** The option text of a format: "16:9 Widescreen, 1344 x 768". */
export function formatLabel(key: string): string {
  const [name, w, h] = FORMATS[key] ?? ['', 0, 0];
  return `${key} ${name}, ${w} x ${h}`;
}

/** The size in pixels of a format, or undefined when it is not one of them. */
export const formatSize = (key: string): string | undefined => {
  const f = FORMATS[key];
  return f && `${f[1]} x ${f[2]}`;
};
