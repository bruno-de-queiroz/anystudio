export interface OldView {
  i: string;
  n?: string;
  multi?: 'body' | 'face' | '';
  say?: string;
  wear?: string;
  made?: { wear?: string; look?: string; [key: string]: unknown };
  [key: string]: unknown;
}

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
