import { unzipSync, strFromU8, type Unzipped } from 'fflate'
import { makeDeck, type Content } from './model'

export const extensions = ['pdf', 'pptx', 'docx', 'txt', 'md', 'markdown', 'png', 'jpg', 'jpeg', 'webp']
const MB = 1024 * 1024
const maxSlides = 120
const tooMany = 'Choose a shorter file. A deck can contain up to 120 pages.'

type Converter = {
  memory: WebAssembly.Memory
  reserve: (size: number) => number
  convert: (markdown: number) => number
  output: () => number
}
let core: Converter | undefined

async function paginate(text: string, markdown = false): Promise<Content[]> {
  const bytes = new TextEncoder().encode(text)
  if (bytes.length > MB) throw Error(tooMany)
  if (!core) {
    const module = await WebAssembly.instantiateStreaming(fetch('/core.wasm'))
    core = module.instance.exports as Converter
  }
  const start = core.reserve(bytes.length)
  new Uint8Array(core.memory.buffer, start, bytes.length).set(bytes)
  const length = core.convert(Number(markdown))
  const result = new Uint8Array(core.memory.buffer, core.output(), length)
  return JSON.parse(new TextDecoder().decode(result))
}

async function snapshot(canvas: HTMLCanvasElement) {
  const image = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Could not render this page.'))),
      'image/webp',
      0.93,
    ),
  )
  return { bytes: await image.arrayBuffer(), type: image.type }
}

async function photo(file: Blob) {
  const bitmap = await createImageBitmap(file)
  try {
    if (!bitmap.width || !bitmap.height) throw Error('Invalid image')
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await snapshot(canvas)
  } finally {
    bitmap.close()
  }
}

async function readPdf(file: File, report: (progress: string) => void, remaining: number) {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
  const base = location.origin + '/pdfjs/'
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    wasmUrl: base + 'wasm/',
    standardFontDataUrl: base + 'standard_fonts/',
    iccUrl: base + 'iccs/',
    maxImageSize: 48_000_000,
  })
  try {
    const doc = await task.promise
    if (doc.numPages > remaining) throw Error(tooMany)
    const pages: Content[] = []
    const canvas = document.createElement('canvas')
    for (let i = 1; i <= doc.numPages; i++) {
      report('Page ' + i + ' / ' + doc.numPages)
      const page = await doc.getPage(i)
      const size = page.getViewport({ scale: 1 })
      const view = page.getViewport({ scale: 2048 / Math.max(size.width, size.height) })
      canvas.width = Math.ceil(view.width)
      canvas.height = Math.ceil(view.height)
      await page.render({ canvas, viewport: view }).promise
      pages.push({ title: '', body: '', image: await snapshot(canvas) })
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}

function xml(files: Unzipped, name: string) {
  if (!files[name]) throw Error('Missing document content')
  const source = strFromU8(files[name])
  if (/<!DOCTYPE/i.test(source)) throw Error('Unsupported XML')
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('Invalid XML')
  return doc
}
const elements = (doc: Element | Document, tag: string) => Array.from(doc.getElementsByTagNameNS('*', tag))
const paragraphs = (doc: Element | Document) =>
  elements(doc, 'p')
    .map((p) =>
      elements(p, 't')
        .map((t) => t.textContent)
        .join('')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')

function relations(files: Unzipped, path: string) {
  const name = path.replace(/([^/]+)$/, '_rels/$1.rels')
  const result = new Map<string, string>()
  if (files[name]) {
    for (const rel of elements(xml(files, name), 'Relationship')) {
      if (rel.getAttribute('TargetMode') === 'External') continue
      const target = new URL(rel.getAttribute('Target')!, 'https://local/' + path)
      if (target.origin === 'https://local')
        result.set(rel.getAttribute('Id')!, decodeURIComponent(target.pathname.slice(1)))
    }
  }
  return result
}

async function office(file: File, word: boolean, remaining: number) {
  let total = 0
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      if (
        !(
          word
            ? /^word\/document\.xml$/
            : /^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(?:_rels\/)?slide\d+\.xml(?:\.rels)?|notesSlides\/notesSlide\d+\.xml|media\/[^/]+\.(?:png|jpe?g|webp))$/i
        ).test(entry.name)
      )
        return false
      total += entry.originalSize
      if (entry.originalSize > 20 * MB || total > 80 * MB) throw Error('The expanded document is too large.')
      return true
    },
  })
  if (word) {
    const doc = xml(files, 'word/document.xml')
    const lines = elements(doc, 'p').map((p) => {
      const style = elements(p, 'pStyle')[0]?.getAttribute('w:val') ?? ''
      const text = elements(p, 't')
        .map((t) => t.textContent)
        .join('')
      return /^Heading[12]$/i.test(style) ? '---\n' + text : text
    })
    return paginate(lines.join('\n'))
  }
  const main = 'ppt/presentation.xml'
  const links = relations(files, main)
  const order = elements(xml(files, main), 'sldId').map((s) => links.get(s.getAttribute('r:id')!))
  if (order.length > remaining) throw Error(tooMany)
  const pages: Content[] = []
  for (const name of order) {
    if (!name) throw Error('Missing page')
    const doc = xml(files, name)
    const rels = relations(files, name)
    const notes = [...rels.values()].find((path) => path.startsWith('ppt/notesSlides/'))
    const speaker =
      notes && files[notes]
        ? elements(xml(files, notes), 'sp')
            .filter((s) => elements(s, 'ph')[0]?.getAttribute('type') === 'body')
            .map(paragraphs)
            .join('\n')
        : ''
    const slide = await paginate(paragraphs(doc))
    const pictures = elements(doc, 'blip').map((pic) => rels.get(pic.getAttribute('r:embed')!))
    const media = pictures.find((path) => path && files[path])
    if (media) {
      if (!slide.length) slide.push({ title: '', body: '' })
      slide[0].image = await photo(new Blob([files[media].slice()]))
    }
    if (!slide.length)
      throw Error('A page contains only unsupported objects. Export to PDF and import it instead.')
    slide[0].speaker = speaker
    pages.push(...slide)
    if (pages.length > remaining) throw Error(tooMany)
  }
  return pages
}

export async function importDeck(files: File[], report: (progress: string) => void) {
  if (!files.length) throw Error('Choose at least one file.')
  if (files.reduce((sum, f) => sum + f.size, 0) > 50 * MB) throw Error('Choose up to 50 MB of files at once.')
  const slides: Content[] = []
  for (const file of files) {
    const ext = file.name.split('.').pop()!.toLowerCase()
    if (!extensions.includes(ext)) throw Error('Unsupported file type: ' + file.name)
    report(file.name)
    const remaining = maxSlides - slides.length
    let pages: Content[]
    try {
      if (ext === 'pdf') pages = await readPdf(file, report, remaining)
      else if (ext === 'docx' || ext === 'pptx') pages = await office(file, ext === 'docx', remaining)
      else if (['txt', 'md', 'markdown'].includes(ext)) {
        if (file.size > MB) throw Error(tooMany)
        pages = await paginate(
          new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
          ext !== 'txt',
        )
      } else pages = [{ title: '', body: '', image: await photo(file) }]
    } catch (err) {
      if (
        err instanceof Error &&
        [
          tooMany,
          'A page contains only unsupported objects. Export to PDF and import it instead.',
          'The expanded document is too large.',
        ].includes(err.message)
      )
        throw err
      throw Error(
        'Could not read “' + file.name + '”. Check that the file opens and is not password-protected.',
      )
    }
    if (!pages.length) throw Error('No readable content in “' + file.name + '”.')
    if (pages.length > remaining) throw Error(tooMany)
    slides.push(...pages)
  }
  return makeDeck(files[0].name.replace(/\.[^.]+$/, '') || 'Untitled deck', slides)
}
