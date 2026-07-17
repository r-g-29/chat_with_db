import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: false,
  outputFileTracingRoot: __dirname,
  typescript: {
    // Skip type checking during compilation to save memory
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  productionBrowserSourceMaps: false,
}

export default nextConfig
