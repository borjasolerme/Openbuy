import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  cacheComponents: true,
  partialPrefetching: true,
  // @openbuy/merchant ships TypeScript source.
  transpilePackages: ['@openbuy/merchant'],
};

export default nextConfig;
