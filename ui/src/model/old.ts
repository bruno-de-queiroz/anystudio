/** The project format 1, as the old scripts write it. Only what the model reads is named. */

export interface OldView {
  i: string;
  n?: string;
  multi?: 'body' | 'face' | '';
  say?: string;
  wear?: string;
  made?: { wear?: string; look?: string; [key: string]: unknown };
  [key: string]: unknown;
}

/** One entry of an asset's versions: everything about its pictures at that time. */
export interface OldWords {
  i?: string;
  one?: boolean;
  look?: string;
  wear?: string;
  made?: OldView['made'];
  vs?: OldView[];
  vn?: string;
  say?: string;
}

export interface OldAsset extends OldWords {
  t: string;
  n: string;
  tall?: number;
  wide?: number;
  kg?: number;
  how?: string;
  vers?: OldWords[];
  room?: { i: string; [key: string]: unknown };
  [key: string]: unknown;
}
