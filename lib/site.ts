/**
 * Absolute origin for canonical URLs, Open Graph tags, robots and sitemap.
 *
 * Vercel injects VERCEL_PROJECT_PRODUCTION_URL automatically; set
 * NEXT_PUBLIC_SITE_URL explicitly on any other host.
 */
const fromEnv =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined);

export const siteUrl = (fromEnv ?? 'http://localhost:3000').replace(/\/$/, '');
