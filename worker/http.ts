import type { ApiErrorBody } from '../src/api/types';

export interface Env {
  DB: D1Database;
  /**
   * Comma-separated site origins allowed to call the API (e.g. the custom domain and the old
   * GitHub Pages URL); any http://localhost origin is also allowed for development.
   */
  SITE_ORIGINS: string;
  /** Cloudinary cloud for signed photo uploads (public; a `vars` entry in wrangler.jsonc). */
  CLOUDINARY_CLOUD_NAME?: string;
  /** Worker secrets (`wrangler secret put`; `.dev.vars` locally). Uploads are off without them. */
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Guest the error is about, when it's about one (lets the page highlight their section). */
    readonly guest?: string,
  ) {
    super(message);
  }
}

export function corsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers({
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  });
  const origin = request.headers.get('Origin');
  if (origin && (siteOrigins(env).includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin))) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return headers;
}

function siteOrigins(env: Env): string[] {
  return (env.SITE_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function json(body: unknown, status: number, headers: Headers): Response {
  const out = new Headers(headers);
  out.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers: out });
}

export function errorResponse(error: unknown, headers: Headers): Response {
  if (error instanceof HttpError) {
    const body: ApiErrorBody = { error: error.message, guest: error.guest };
    return json(body, error.status, headers);
  }
  console.error(error);
  return json({ error: 'Something went wrong. Please try again.' } satisfies ApiErrorBody, 500, headers);
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, 'Invalid request.');
  }
}

/** `?, ?, ?` for an IN (…) list. Callers must not pass an empty list. */
export function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}
