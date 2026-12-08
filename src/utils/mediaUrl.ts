import { Config } from '@/constants/config';

const API = (() => {
  const match = /^(https?):\/\/([^/]+)/i.exec(Config.apiBaseUrl);
  return match ? { scheme: match[1].toLowerCase(), host: match[2].toLowerCase() } : null;
})();

/**
 * Makes an image URL from the API loadable on every platform:
 *  - relative media paths ("/api/studyhalls/media/…") get the API host;
 *  - an "http://" URL on the API's own host is upgraded to the API's scheme. Older backend responses built
 *    photo URLs as http:// behind the TLS proxy; release Android builds block cleartext HTTP, so those photos
 *    never appeared. (The backend now builds https:// URLs; this keeps already-cached responses working.)
 * External (CDN) URLs are returned unchanged.
 */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return `${Config.apiBaseUrl}${trimmed}`;
  if (API?.scheme === 'https' && /^http:\/\//i.test(trimmed)) {
    const host = /^http:\/\/([^/]+)/i.exec(trimmed)?.[1]?.toLowerCase();
    if (host === API.host) return `https://${trimmed.slice('http://'.length)}`;
  }
  return trimmed;
}
