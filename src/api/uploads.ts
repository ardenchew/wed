import type { UploadSignature } from '../uploads/shared';
import { apiRequest, type Credentials } from './client';

/** A one-time Cloudinary signature for one photo of `guest` (admins only). */
export const signUpload = (credentials: Credentials, guest: string) =>
  apiRequest<UploadSignature>('POST', '/admin/uploads/sign', { credentials, body: { guest } });

/**
 * Sends `file` straight to Cloudinary with a signature from `signUpload`, reporting progress from
 * 0 to 1. Resolves with the stored public id. Uses XHR because fetch can't report upload progress.
 */
export function uploadToCloudinary(
  signed: UploadSignature,
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('signature', signed.signature);
  for (const [key, value] of Object.entries(signed.params)) form.append(key, value);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', signed.uploadUrl);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      const body = xhr.response as { public_id?: string; error?: { message?: string } } | null;
      // Cloudinary's messages can end with debugging detail (". String to sign - '…'"); drop it.
      const message = body?.error?.message?.split(/\.? String to sign/)[0].replace(/ [0-9a-f]{40}$/, '');
      if (xhr.status >= 200 && xhr.status < 300 && body?.public_id) resolve(body.public_id);
      else reject(new Error(message ? `Cloudinary: ${message}.` : 'The upload failed.'));
    };
    xhr.onerror = () => reject(new Error('Couldn’t reach Cloudinary. Check your connection and try again.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}
