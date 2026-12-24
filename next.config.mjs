/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // the floating dev badge sat over the HUD's bottom-left resource bar
  devIndicators: false,
  // Requested 2026-07-31: `npm run dev` was sitting around ~2GB. Webpack's
  // dev-mode module graph for this project is large (three.js/R3F/drei plus
  // every game module), and its default in-memory caching optimizes for
  // rebuild SPEED over footprint. This is Next's own official knob for
  // exactly that trade-off ("reduces the max size of the heap but may
  // increase compile times slightly" — next.config type docs) — not a
  // workaround, the documented lever for this exact complaint.
  experimental: {
    webpackMemoryOptimizations: true,
  },
  poweredByHeader: false,
  // Only what a built game is served with: `next dev` keeps its own, so an editor's preview pane can still frame the
  // page and a model exported again shows at the next reload.
  headers: async () => (process.env.NODE_ENV !== 'production' ? [] : [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    {
      // some 500 models, textures and sounds, each asked about again on every visit without this: kept an hour, and for
      // a week after that shown at once while the browser asks in the background
      source: '/assets/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=604800' }],
    },
  ]),
};

export default nextConfig;
