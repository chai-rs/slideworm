import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'export',
  // Only Next's build can check its generated validator against its own route types.
  typescript: { tsconfigPath: 'tsconfig.next.json' },
}

export default config
