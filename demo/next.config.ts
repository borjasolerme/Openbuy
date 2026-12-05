import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  cacheComponents: true,
  partialPrefetching: true,
  // Mastra (the shopping agent on /agent) loads Node-only modules, like LibSQL, the bundler can't bundle.
  serverExternalPackages: ['@mastra/core', '@mastra/memory', '@mastra/libsql', '@mastra/ai-sdk', '@libsql/client'],
};

export default nextConfig;
