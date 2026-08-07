import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

/**
 * Sent on every response. Deliberately conservative: this app proxies user API
 * keys, so the browser should be locked down as far as the feature set allows.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  {
    // Only meaningful over HTTPS; browsers ignore it on plain http://localhost.
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // SSE responses must never be buffered or compressed by the Next.js layer,
  // otherwise chunks arrive batched at the end of the request.
  compress: false,

  poweredByHeader: false,

  // The parent directory is itself a git repo with a lockfile, so Turbopack
  // would otherwise infer the home directory as the workspace root.
  turbopack: {
    root: dirname(fileURLToPath(import.meta.url)),
  },

  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        // Streaming endpoint: never cached, never buffered by a CDN.
        source: '/api/:path*',
        headers: [
          ...securityHeaders,
          { key: 'Cache-Control', value: 'no-store, no-transform' },
          { key: 'X-Accel-Buffering', value: 'no' },
        ],
      },
    ];
  },
};

export default nextConfig;
