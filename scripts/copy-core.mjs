import { copyFileSync, cpSync } from 'node:fs'
copyFileSync('core/target/wasm32-unknown-unknown/release/slideworm.wasm', 'public/core.wasm')
for (const dir of ['standard_fonts', 'cmaps', 'wasm', 'iccs', 'LICENSE']) {
  cpSync('node_modules/pdfjs-dist/' + dir, 'public/pdfjs/' + dir, { recursive: true })
}
copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'public/pdfjs/pdf.worker.min.mjs')
