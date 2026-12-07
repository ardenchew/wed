import type { GuestPolaroid } from '../types';

/** A polaroid row in the guest dialog: the saved fields plus upload state. */
export interface PolaroidRow extends GuestPolaroid {
  /** Stable React key, so uploads land in the right row after reordering or removal. */
  id: string;
  /** Set while a photo is uploading into this row. */
  upload?: { fileName: string; progress: number };
  error?: string;
}

let nextRowId = 0;
export const newRow = (polaroid: GuestPolaroid = { publicId: '', dateText: '' }): PolaroidRow => ({
  ...polaroid,
  id: `row${(nextRowId += 1)}`,
});

export const toPolaroidRows = (polaroids: GuestPolaroid[]): PolaroidRow[] => polaroids.map(newRow);

export const fromPolaroidRows = (rows: PolaroidRow[]): GuestPolaroid[] =>
  rows.map(({ publicId, dateText }) => ({ publicId, dateText }));

