import path from 'node:path'
import type { NextConfig } from 'next'

// Caravane day app: runs on a laptop with no internet. `output: 'standalone'` produces a
// self-contained server that scripts/bundle.mjs copies into the portable folder.
const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
  // Phones load the app over plain http on the local network: no dev indicator in the way.
  devIndicators: false,
}

export default nextConfig
