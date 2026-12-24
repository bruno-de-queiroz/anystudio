/** The picture formats of a film: its name and its size at one megapixel. The same table as FMT in app.js. */
export const FORMATS: Record<string, { name: string; size: [number, number] }> = {
  '16:9': { name: 'Widescreen', size: [1344, 768] },
  '1.85:1': { name: 'Cinema', size: [1376, 736] },
  '2.39:1': { name: 'Scope', size: [1568, 672] },
  '4:3': { name: 'Classic', size: [1024, 768] },
  '1:1': { name: 'Square', size: [768, 768] },
  '4:5': { name: 'Portrait', size: [768, 960] },
  '9:16': { name: 'Vertical', size: [768, 1344] },
};

export const DEFAULT_FORMAT = '16:9';
export const QUALITIES = ['Draft', 'Final'];

export const formatOf = (format: unknown) => FORMATS[String(format)] ?? FORMATS[DEFAULT_FORMAT]!;

export const formatSize = (format: unknown): [number, number] => formatOf(format).size;

/** The words of a format in a menu: "16:9 Widescreen, 1344 x 768". */
export const formatLabel = (format: string): string => {
  const { name, size } = formatOf(format);
  return `${format} ${name}, ${size[0]} x ${size[1]}`;
};
