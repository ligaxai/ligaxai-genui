/**
 * Where generated views may send a person and load from. A model writes the URLs, so a host decides
 * the hosts.
 *
 * - **Links:** https only, always confirmed with the host named. With `allowedLinkHosts`, a host off
 *   the list cannot open at all (the button says why). Without it, any https host may open after the
 *   confirmation — the platform's behaviour since launch.
 * - **Images and media:** never loaded unless their host is on `allowedImageHosts`. An image is a
 *   request the person did not choose (a tracking pixel, an IP leak), so the default is nothing: the
 *   alt text is shown instead.
 *
 * Entries are host names (`cdn.example.com`) or a wildcard for subdomains (`*.example.com`, which does
 * not match `example.com` itself).
 */

/** The https URL's host, or null for anything else (javascript:, data:, http:, garbage). */
export function httpsHost(href: string): string | null {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && url.hostname ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function hostMatches(host: string, allowed: readonly string[]): boolean {
  const h = host.toLowerCase();
  return allowed.some((entry) => {
    const e = entry.trim().toLowerCase();
    if (e.startsWith('*.')) return h.endsWith(e.slice(1)) && h.length > e.length - 1;
    return h === e;
  });
}

/** Whether a link may open: https, and on the list when there is one. */
export function linkAllowed(href: string | undefined, allowed?: readonly string[]): boolean {
  if (!href) return false;
  const host = httpsHost(href);
  if (!host) return false;
  return allowed ? hostMatches(host, allowed) : true;
}

/** Whether an image or media URL may load: https and on the list (no list → nothing loads). */
export function imageAllowed(src: string | undefined, allowed?: readonly string[]): boolean {
  if (!src || !allowed?.length) return false;
  const host = httpsHost(src);
  return Boolean(host && hostMatches(host, allowed));
}
