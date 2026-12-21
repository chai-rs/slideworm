export type Tool = 'select' | 'laser' | 'pen' | 'highlighter' | 'sticky' | 'eraser'
export type LaserMode = 'trail' | 'trace' | 'spotlight'
export type Point = { x: number; y: number }
export type Stroke = { id: string; path: string; color: string; width: number; translucent: boolean }
export type Note = Point & {
  id: string
  text: string
  color: string
  width?: number
  height?: number
  fontSize?: number
}
export const defaultNoteSize = { width: 19, height: 32.6 }

// Dimensions are percentages of the slide. Font sizes use the same 1600 × 900 canvas as ink.
export function noteBounds(note: Note) {
  const { width = defaultNoteSize.width, height = defaultNoteSize.height } = note
  return {
    x: Math.min(note.x, 100 - width),
    y: Math.max(1.3, Math.min(note.y, 100 - height)),
    width,
    height,
  }
}

export function noteFontSize(note: Note) {
  const { width, height } = noteBounds(note)
  return note.fontSize ?? Math.round(Math.min(96, width * 2.2, height * 1.5))
}
export type Marks = { notes: Note[]; strokes: Stroke[] }
export type Media = { bytes: ArrayBuffer; type: string }
export type Content = { title: string; body: string; image?: Media; demo?: number; speaker?: string }
export type Slide = Content & Marks & { id: string }
export type Deck = { id: string; title: string; slides: Slide[] }

export const makeSlide = (content: Content): Slide => ({
  id: crypto.randomUUID(),
  ...content,
  strokes: [],
  notes: [],
})
export const makeDeck = (title: string, pages: Content[]): Deck => ({
  id: crypto.randomUUID(),
  title,
  slides: pages.map(makeSlide),
})

export function demoDeck(): Deck {
  const pages = [
    ['One space. Full focus.', 'Introduce Orbit and ask how many tabs people have open right now.'],
    ['Work is scattered.', 'Describe the time lost switching between chat, documents and tasks.'],
    ['Meet Orbit.', 'Walk through the shared space where every decision stays with its project.'],
    ['Early traction', 'Explain how the first teams found Orbit and why they stayed.'],
    ['The business model', 'Explain the free workspace and the switch to paid seats.'],
    ['Go to market', 'Show how design partners introduce other teams.'],
    ['The ask', 'Describe how the seed round funds the next 18 months.'],
    ['Let’s talk.', 'Invite questions and offer a live demo.'],
  ]
  return {
    ...makeDeck(
      'Orbit — Seed Pitch',
      pages.map(([title, speaker], demo) => ({ title, speaker, demo, body: '' })),
    ),
    id: 'orbit',
  }
}
