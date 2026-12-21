import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-thai'
import '@fontsource-variable/source-serif-4/standard.css'
import '@fontsource-variable/source-serif-4/standard-italic.css'
import '@fontsource/mali/latin-500.css'
import '@fontsource/mali/thai-500.css'
import '../style.css'
import '../slides.css'

export const metadata: Metadata = {
  title: 'Slideworm',
  description:
    'Import and present your pitch deck with a laser pointer, ink and sticky notes. Works offline on your device.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/worm.svg', apple: '/icon-192.png' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fafaf8',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
