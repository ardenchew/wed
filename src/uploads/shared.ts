/**
 * Photo upload rules shared by the admin page and the API Worker. Keep this file free of browser-
 * and Worker-only APIs: both bundles import it.
 *
 * Uploads are signed: the Worker (which alone knows the Cloudinary API secret) signs one upload at
 * a time, choosing the public id itself, and the browser sends the file straight to Cloudinary
 * with that signature. Cloudinary rejects any upload whose parameters differ from the signed ones.
 */

/** Formats Cloudinary will accept (it checks the file itself, not its name). */
export const UPLOAD_FORMATS = ['jpg', 'png', 'webp', 'heic', 'heif'] as const;

/** For the file picker. HEIC files often have no MIME type, hence the extensions too. */
export const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

/**
 * Largest file the page will send. Cloudinary's free plan refuses images over 10 MB anyway;
 * raise this if the account is on a plan with a higher limit.
 */
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Applied by Cloudinary on the way in, so the stored original is never bigger than the site
 * needs (the largest polaroid srcset width is 1800).
 */
export const UPLOAD_INCOMING_TRANSFORMATION = 'c_limit,h_2400,w_2400';

/** Every uploaded guest photo lives under this prefix. */
export const UPLOAD_ROOT = 'wed/guests';

/** Folder for photos picked before a new guest has a slug. */
export const UPLOAD_UNSORTED = 'unsorted';

/** Body of `POST /admin/uploads/sign`. */
export interface UploadSignRequest {
  /** The guest the photo is for (their slug, or a would-be slug for a new guest). */
  guest?: string;
}

/** What `POST /admin/uploads/sign` returns: everything the browser needs for one upload. */
export interface UploadSignature {
  /** Cloudinary's upload endpoint for this cloud. */
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  /** The public id the photo will get; Cloudinary returns the same one. */
  publicId: string;
  /** The signed parameters, to send as form fields exactly as given. */
  params: Record<string, string>;
}

/** The folder segment for a guest: their slug if it looks like one, else `unsorted`. */
export function uploadFolderFor(guest: unknown): string {
  return typeof guest === 'string' && /^[a-z0-9_]{1,60}$/.test(guest) ? guest : UPLOAD_UNSORTED;
}

/** Why a picked file can't be uploaded, or null if it can. */
export function uploadProblem(file: { name: string; type: string; size: number }): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const knownExtension = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(extension);
  const knownType = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type);
  if (!knownType && !knownExtension) return `${file.name} isn’t a JPEG, PNG, WebP or HEIC photo.`;
  if (file.size > UPLOAD_MAX_BYTES) {
    return `${file.name} is over ${UPLOAD_MAX_BYTES / 1024 / 1024} MB.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}
