import {
  UPLOAD_FORMATS,
  UPLOAD_INCOMING_TRANSFORMATION,
  UPLOAD_ROOT,
  uploadFolderFor,
  type UploadSignature,
  type UploadSignRequest,
} from '../src/uploads/shared';
import { HttpError, type Env } from './http';

/**
 * Cloudinary's upload signature: SHA-1 (hex) of the parameters sorted by name, joined as
 * `name=value&…`, with the API secret appended. `file`, `api_key`, `cloud_name` and
 * `resource_type` are never signed. https://cloudinary.com/documentation/authentication_signatures
 */
export async function cloudinarySignature(params: Record<string, string | number>, apiSecret: string): Promise<string> {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(toSign + apiSecret));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Signs one photo upload for a guest. The Worker picks the public id (under
 * `wed/guests/<guest>/`), the allowed formats and the incoming size limit; Cloudinary rejects the
 * upload if the browser changes any of them, and the signature expires after an hour.
 */
export async function signUpload(env: Env, body: UploadSignRequest | null): Promise<UploadSignature> {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpError(503, 'Photo uploads aren’t set up yet. Type an image id instead.');
  }

  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const random = [...crypto.getRandomValues(new Uint8Array(5))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const publicId = `${UPLOAD_ROOT}/${uploadFolderFor(body?.guest)}/${date}_${random}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const params: Record<string, string> = {
    allowed_formats: UPLOAD_FORMATS.join(','),
    overwrite: 'false',
    public_id: publicId,
    transformation: UPLOAD_INCOMING_TRANSFORMATION,
  };

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    apiKey,
    timestamp,
    signature: await cloudinarySignature({ ...params, timestamp }, apiSecret),
    publicId,
    params,
  };
}
