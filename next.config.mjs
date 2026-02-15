/** @type {import('next').NextConfig} */
const nextConfig = {
  // Prevent build from failing on TS errors (as you intended)
  typescript: {
    ignoreBuildErrors: true,
  },

  // Required for Docker / static environments
  images: {
    unoptimized: true,
  },

  // Enable standalone output for Docker (Disabled on Windows to fix EPERM symlink errors)
  output: process.platform === 'win32' ? undefined : 'standalone',

  async rewrites() {
    return [
      {
        source: '/api/ai/:path*',
        destination: 'http://localhost:5000/api/ai/:path*',
      },
      {
        source: '/api/scan/:path*',
        destination: 'http://localhost:5000/api/scan/:path*',
      },
      {
        source: '/api/user/:path*',
        destination: 'http://localhost:5000/api/user/:path*',
      },
    ]
  },
}

export default nextConfig
