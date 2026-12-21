import { defineConfig } from 'vite'
import vinext from 'vinext'

// Preview only the static files deployed to Cloudflare.
export default defineConfig(({ isPreview }) =>
  isPreview ? { build: { outDir: 'dist/client' } } : { plugins: [vinext()] },
)
