import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

const HASH_PREFIX = '#design=';
export const MAX_RECOMMENDED_SHARE_URL_LENGTH = 8000;

export function encodeDesignToHash(yaml: string): string {
  return `${HASH_PREFIX}${compressToEncodedURIComponent(yaml)}`;
}

export function decodeDesignFromHash(hash: string): string | null {
  if (!hash.startsWith(HASH_PREFIX)) {
    return null;
  }
  const encoded = hash.slice(HASH_PREFIX.length);
  if (encoded.length === 0) {
    return null;
  }
  try {
    const decoded = decompressFromEncodedURIComponent(encoded);
    return typeof decoded === 'string' && decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export function buildShareUrl(yaml: string, baseHref?: string): string {
  const href = baseHref ?? (typeof window !== 'undefined' ? window.location.href : 'http://localhost/');
  const baseWithoutHash = href.split('#')[0] ?? href;
  return `${baseWithoutHash}${encodeDesignToHash(yaml)}`;
}
