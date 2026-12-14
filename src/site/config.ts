export const SITE_URL = 'https://hamishburke.com';
export const SITE_NAME = 'Hamish Burke';
export const SITE_DESCRIPTION =
  'Hamish Burke is a software developer in Wellington, New Zealand. Independent projects, client work, and notes on AI and software systems.';
export const SITE_AUTHOR = 'Hamish Burke';
export const CONTACT_EMAIL = 'hamish@hamishburke.com';
export const AGENT_EMAIL = 'elio@hamishburke.com';
export const BOOKING_URL = 'https://cal.com/hamishburke/30min';

export const SOCIAL_PROFILES = {
  github: 'https://github.com/hamishburke',
  linkedin: 'https://www.linkedin.com/in/hamishburke',
  twitter: 'https://twitter.com/Slaymishh',
  instagram: 'https://instagram.com/hamishburke.studio',
} as const;

export const TWITTER_HANDLE = '@Slaymishh';
export const LOCALE = 'en-NZ';
/**
 * The id of the visually hidden "opens in a new tab" note Footer.astro renders
 * once per page. Every link with target="_blank" points aria-describedby at it,
 * and tests/build-output.test.ts checks that none is missed.
 */
export const NEW_TAB_NOTE_ID = 'new-tab-note';

export function absoluteUrl(pathOrUrl: string, base: string = SITE_URL): string {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return new URL(path, `${base}/`).toString();
}

/**
 * Public route for a prerendered page. Under build.format 'file' Astro sets
 * Astro.url to the output filename, so metadata has to map it back.
 */
export function publicPathFromAstro(requestUrl: URL): string {
  return (
    requestUrl.pathname
      .replace(/\/index\.html$/, '/')
      .replace(/\.html$/, '')
      .replace(/\/$/, '') || '/'
  );
}
