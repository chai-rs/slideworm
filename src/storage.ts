import { get, getMany, setMany, keys, delMany } from 'idb-keyval'
import type { Deck, Media } from './model'

type Images = Record<string, Media>
let storedImages = ''

export async function resumeDeck() {
  const [current, stored] = await Promise.all([get<string>('current'), keys<string>()])
  // Another tab can delete the last-opened deck while keeping its own deck.
  if (current && stored.includes('deck:' + current)) return loadDeck(current)
  const first = stored.find((key) => key.startsWith('deck:'))
  return first ? loadDeck(first.slice(5)) : null
}

export async function loadDeck(key: string): Promise<Deck> {
  const [deck, images] = (await getMany(['deck:' + key, 'images:' + key])) as [
    Deck | undefined,
    Images | undefined,
  ]
  if (!deck) throw Error('This deck is unavailable.')
  if (images) for (const slide of deck.slides) slide.image = images[slide.id]
  return deck
}

export async function saveDeck(deck: Deck) {
  // Images are immutable. Drawing on one page shouldn't rewrite the whole PDF.
  const images: Images = {}
  const slides = deck.slides.map(({ image, ...slide }) => {
    if (image) images[slide.id] = image
    return slide
  })
  const fingerprint = deck.id + ':' + Object.keys(images).sort().join(',')
  const entries: [string, unknown][] = [
    ['deck:' + deck.id, { ...deck, slides }],
    ['title:' + deck.id, deck.title],
    ['current', deck.id],
  ]
  if (fingerprint !== storedImages) entries.push(['images:' + deck.id, images])
  storedImages = ''
  await setMany(entries)
  storedImages = fingerprint
}

export async function library() {
  const ids = (await keys<string>()).filter((key) => key.startsWith('title:'))
  return Promise.all(ids.map(async (key) => ({ id: key.slice(6), title: await get<string>(key) })))
}

export const removeDeck = (id: string) => delMany(['deck:' + id, 'title:' + id, 'images:' + id])
