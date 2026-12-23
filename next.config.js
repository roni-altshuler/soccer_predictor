const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  sw: 'sw.js',
  // Reduce stale client bundles after deploy by avoiding aggressive nav caching.
  cacheOnFrontEndNav: false,
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: true,
  workboxOptions: {
    disableDevLogs: true,
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
  },
})

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  outputFileTracingExcludes: {
    '/{explore,lab,api/v1/forecast-lab}': [
      './backend/data/{cache,models,historical,diagnostics,odds,evaluation,injuries}/**',
      './backend/data/*.{sqlite,duckdb,pkl}',
    ],
  },
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'flagcdn.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.fotmob.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'a.espncdn.com',
        pathname: '/**',
      },
    ],
  },
  // Include prediction data files in serverless function bundles
  outputFileTracingIncludes: {
    '/explore': [
      './backend/data/explorer/**',
      './backend/data/predictions/predictions_*.json',
      './backend/data/predictions/season_projections.json',
      './backend/data/predictions/projection_history.jsonl',
    ],
    '/api/v1/season/refresh-status': ['./backend/data/predictions/season_refresh_status.json'],
    '/lab': ['./backend/data/predictions/season_fixtures.json', './backend/data/explorer/**'],
    '/api/v1/forecast-lab': ['./backend/data/predictions/season_fixtures.json', './backend/data/explorer/**'],
    '/api/v1/tracking/*': ['./backend/data/predictions/**'],
    '/api/v1/match-evidence': ['./backend/data/predictions/predictions_*.json'],
    '/api/v1/ai/*': ['./backend/data/diagnostics/**'],
    '/api/world-cup/*': ['./backend/data/worldcup/**'],
    '/world-cup': ['./backend/data/worldcup/**'],
    '/world-cup/compare': ['./backend/data/worldcup/**'],
  },
}

module.exports = withPWA(nextConfig)
