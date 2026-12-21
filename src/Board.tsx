import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { LaserPointer, type Point as LaserPoint } from '@excalidraw/laser-pointer'
import { Button } from '@ui-sdk/react/button'
import { Separator } from '@ui-sdk/react/separator'
import { Textarea } from '@ui-sdk/react/textarea'
import { Check, Trash2 } from 'lucide-react'
import { ColorPalette } from './components/ColorPalette'
import { committedSize, NoteFontSize } from './components/NoteFontSize'
import { Page, Ink, Fit, noteStyle, type PageProps } from './SlideView'
import {
  defaultNoteSize,
  noteBounds,
  noteFontSize,
  type LaserMode,
  type Marks,
  type Note,
  type Point,
  type Stroke,
  type Tool,
} from './model'

const colors = {
  Green: '#bdeabf',
  Lime: '#f3fa89',
  Yellow: '#ffeb84',
  Pink: '#ffc2b8',
  Blue: '#bde5fd',
  Periwinkle: '#8facff',
}
const clamp = (n: number, max: number, min = 0) => Math.max(min, Math.min(max, n))
const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
type Corner = (typeof corners)[number]
const coords = (point: Point) => Math.round(point.x * 16) + ' ' + Math.round(point.y * 9)

function adjustNote(note: Note, dx: number, dy: number, corner?: Corner): Note {
  const { x, y, width, height } = noteBounds(note)
  if (!corner) {
    return { ...note, x: clamp(x + dx, 100 - width), y: clamp(y + dy, 100 - height, 1.3) }
  }
  const left = corner.endsWith('left')
  const top = corner.startsWith('top')
  const w = clamp(width + (left ? -dx : dx), left ? x + width : 100 - x, 10)
  const h = clamp(height + (top ? -dy : dy), top ? y + height - 1.3 : 100 - y, 14)
  return { ...note, x: left ? x + width - w : x, y: top ? y + height - h : y, width: w, height: h }
}

const trailLifetimeMs = 180

function useLaser(mode: LaserMode | undefined) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const trail = useRef<LaserPoint[]>([])
  const frame = useRef(0)
  const fade = useRef<Animation | null>(null)
  const stopResizing = useRef<() => void>(null)
  const tracing = mode === 'trace'
  const spotlight = mode === 'spotlight'

  function startSpotlight(board: HTMLDivElement, light: HTMLSpanElement) {
    let size = 22
    light.style.width = `${size}cqw`
    function resize(e: WheelEvent) {
      const { deltaMode, deltaY } = e
      if (e.ctrlKey || e.metaKey || !deltaY) return
      e.preventDefault()
      // Treat 100 pixels or three lines as one wheel notch, keeping fractional trackpad movement.
      let steps = deltaY / 100
      if (deltaMode === WheelEvent.DOM_DELTA_LINE) steps = deltaY / 3
      if (deltaMode === WheelEvent.DOM_DELTA_PAGE) steps = deltaY
      size = clamp(size - 2 * steps, 56, 6)
      light.style.width = `${size}cqw`
    }
    board.addEventListener('wheel', resize, { passive: false })
    stopResizing.current = () => {
      board.removeEventListener('wheel', resize)
      light.style.width = ''
    }
  }
  function clear() {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    fade.current?.cancel()
    fade.current = null
    trail.current.length = 0
    if (!spotlight) canvas.current?.getContext('2d')?.clearRect(0, 0, 1600, 900)
    hide()
  }
  function paint() {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const cutoff = tracing ? -Infinity : performance.now() - trailLifetimeMs
    const points = trail.current
    while (points.length > 1 && points[1][2] <= cutoff) points.shift()
    ctx.clearRect(0, 0, 1600, 900)
    if (points.length < (tracing ? 1 : 2)) {
      frame.current = 0
      return
    }

    // Use sample time as pressure. Smooth the outline so the head never lags behind the cursor.
    const stroke = new LaserPointer({
      size: 3.5,
      simplify: 0,
      streamline: 0,
      sizeMapping: ({ pressure }) => (tracing ? 1 : 0.16 + 0.84 * ((pressure - cutoff) / trailLifetimeMs)),
    })
    const [first, next] = points
    if (first[2] < cutoff) {
      // Slide the tail between samples instead of dropping a whole segment at once.
      const t = (next[2] - cutoff) / Math.min(trailLifetimeMs, next[2] - first[2])
      stroke.addPoint([next[0] + t * (first[0] - next[0]), next[1] + t * (first[1] - next[1]), cutoff])
    } else stroke.addPoint(first)
    for (let i = 1; i < points.length; i++) stroke.addPoint(points[i])
    const outline = stroke.getStrokeOutline()
    ctx.globalAlpha = tracing ? 1 : (points[points.length - 1][2] - cutoff) / trailLifetimeMs
    ctx.fillStyle = '#ff2347'
    ctx.beginPath()
    ctx.moveTo(outline[0][0], outline[0][1])
    for (let i = 1; i < outline.length; i++) {
      const [x, y] = outline[i - 1]
      const [nx, ny] = outline[i]
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
    }
    ctx.fill()
    frame.current = tracing ? 0 : requestAnimationFrame(paint)
  }
  function point(e: PointerEvent<HTMLDivElement>, drag: boolean) {
    if (e.type === 'pointerdown') {
      clear()
      if (spotlight && tip.current) startSpotlight(e.currentTarget, tip.current)
    }
    if (spotlight && !drag) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (px: number) => clamp(((px - rect.left) * 1600) / rect.width, 1600)
    const y = (py: number) => clamp(((py - rect.top) * 900) / rect.height, 900)
    // Mouse dots use native cursors. The spotlight and pen or touch tips follow the pointer directly.
    if (tip.current && (spotlight || e.pointerType !== 'mouse')) {
      tip.current.hidden = false
      tip.current.style.translate = `${x(e.clientX) / 16}cqw ${y(e.clientY) / 16}cqw`
    }
    if (!drag || spotlight) return
    const points = trail.current
    const now = performance.now()
    const samples = e.nativeEvent.getCoalescedEvents?.()
    for (const event of samples?.length ? samples : [e.nativeEvent]) {
      const px = x(event.clientX)
      const py = y(event.clientY)
      const last = points.at(-1)
      if (last && last[0] === px && last[1] === py) continue
      const time = now - (e.nativeEvent.timeStamp - event.timeStamp)
      points.push([px, py, clamp(time, now, last?.[2])])
    }
    if (!frame.current) frame.current = requestAnimationFrame(paint)
  }
  function hide() {
    stopResizing.current?.()
    stopResizing.current = null
    if (tip.current) tip.current.hidden = true
  }
  function release() {
    hide()
    if (!tracing || !canvas.current) return
    fade.current = canvas.current.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 850, duration: 450 })
    fade.current.onfinish = clear
  }
  return { canvas, tip, point, hide, release, clear }
}

type Gesture = {
  pointer: number
  origin: Point
  note?: Note
  corner?: Corner
  stroke?: Stroke
  moved?: boolean
}
type Props = PageProps & {
  tool: Tool
  laserMode: LaserMode
  color: string
  onChange: (change: Partial<Marks>) => void
  select: () => void
  step: (by: number) => void
  presenting: boolean
}

export function Board({
  slide,
  index,
  total,
  tool,
  laserMode,
  color,
  onChange,
  select,
  step,
  presenting,
}: Props) {
  const activeLaser = tool === 'laser' ? laserMode : undefined
  const laser = useLaser(activeLaser)
  const gesture = useRef<Gesture | null>(null)
  const [drawing, setDrawing] = useState<Stroke>()
  const [moving, setMoving] = useState<Note>()
  const [editing, setEditing] = useState<string>()
  const [draft, setDraft] = useState('')
  const [fontSize, setFontSize] = useState<number>()
  const [fitted, setFitted] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const sizeInput = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!activeLaser) return
    return () => {
      // Releasing a laser after switching to Select must not advance the page.
      gesture.current = null
      laser.clear()
    }
  }, [activeLaser])
  const { notes, strokes } = slide
  const edit = (note: Note) => {
    setEditing(note.id)
    setDraft(note.text)
    setFontSize(note.fontSize)
  }
  useLayoutEffect(() => {
    const bar = menu.current
    if (!bar) return
    const note = bar.parentElement!
    const viewport = note.closest('.viewport')!
    const position = () => {
      const rect = note.getBoundingClientRect()
      const view = viewport.getBoundingClientRect()
      const { offsetWidth: w, offsetHeight: h } = bar
      const above = rect.top - view.top
      const below = view.bottom - rect.bottom
      let left = rect.left + (rect.width - w) / 2
      let top = below < h + 16 && below < above ? rect.top - h - 12 - rect.width * 0.04 : rect.bottom + 12
      if (Math.max(above, below) < h + 16) {
        const right = view.right - rect.right
        if (Math.max(right, rect.left - view.left) >= w + 18) {
          left = right >= w + 18 ? rect.right + 12 : rect.left - w - 12
          top = rect.top + (rect.height - h) / 2
        }
      }
      bar.style.left = clamp(left, view.right - w - 6, view.left + 6) - rect.left + 'px'
      bar.style.top = clamp(top, view.bottom - h - 4, view.top + 4) - rect.top + 'px'
    }
    position()
    area.current?.focus({ preventScroll: true })
    const observer = new ResizeObserver(position)
    observer.observe(note)
    observer.observe(bar)
    observer.observe(viewport)
    viewport.addEventListener('scroll', position)
    return () => {
      observer.disconnect()
      viewport.removeEventListener('scroll', position)
    }
  }, [editing])
  function updateNote(note: Note) {
    onChange({ notes: notes.map((n) => (n.id === note.id ? note : n)) })
  }
  function finishEdit(note: Note) {
    const size = committedSize(sizeInput.current, fontSize)
    setEditing(undefined)
    if (draft !== note.text || size !== note.fontSize) updateNote({ ...note, text: draft, fontSize: size })
  }
  function removeNote(id: string) {
    setEditing(undefined)
    onChange({ notes: notes.filter((n) => n.id !== id) })
  }
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: clamp((100 * (e.clientX - rect.left)) / rect.width, 100),
      y: clamp((100 * (e.clientY - rect.top)) / rect.height, 100),
    }
  }
  function erase(element: Element | null) {
    const id = element?.getAttribute('data-stroke')
    if (id && strokes.some((s) => s.id === id)) onChange({ strokes: strokes.filter((s) => s.id !== id) })
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const target = e.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-note]')?.dataset.note
    const note = notes.find((n) => n.id === id)
    const corner = target.dataset.resize as Corner | undefined
    if (editing && (!corner || id !== editing)) {
      if (id !== editing && document.activeElement instanceof HTMLElement) document.activeElement.blur()
      return
    }
    const p = point(e)
    if (corner) e.preventDefault()
    if (tool === 'sticky') {
      e.preventDefault()
      const { width, height } = defaultNoteSize
      const board = e.currentTarget.getBoundingClientRect()
      const view = e.currentTarget.closest('.viewport')!.getBoundingClientRect()
      const x = (px: number) => ((px - board.left) * 100) / board.width
      const y = (px: number) => ((px - board.top) * 100) / board.height
      const newNote: Note = {
        id: crypto.randomUUID(),
        x: clamp(p.x - width / 2, Math.min(100, x(view.right)) - width, Math.max(0, x(view.left))),
        y: clamp(p.y - height / 2, Math.min(100, y(view.bottom)) - height, Math.max(0, y(view.top)) + 1.3),
        color: colors.Green,
        text: '',
      }
      onChange({ notes: [...notes, newNote] })
      select()
      edit(newNote)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    const drag: Gesture = { origin: p, pointer: e.pointerId, corner }
    gesture.current = drag
    if (tool === 'select' && note) drag.note = note
    if (tool === 'laser') laser.point(e, true)
    if (tool === 'eraser') {
      if (note) removeNote(note.id)
      else erase(e.target as Element)
    }
    if (tool === 'pen' || tool === 'highlighter') {
      const marker = tool === 'highlighter'
      drag.stroke = {
        id: crypto.randomUUID(),
        color,
        width: marker ? 32 : 5,
        translucent: marker,
        path: 'M' + coords(p) + 'l.01 0',
      }
      setDrawing(drag.stroke)
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    const drag = gesture.current
    if (drag && drag.pointer !== e.pointerId) return
    if (tool === 'laser') {
      if (drag || e.pointerType !== 'mouse') laser.point(e, !!drag)
      return
    }
    if (!drag) return
    const p = point(e)
    const dx = p.x - drag.origin.x,
      dy = p.y - drag.origin.y
    if (Math.abs(dx) + Math.abs(dy) > 0.55) drag.moved = true
    if (drag.note && drag.moved) setMoving(adjustNote(drag.note, dx, dy, drag.corner))
    if (drag.stroke) {
      drag.stroke = { ...drag.stroke, path: drag.stroke.path + 'L' + coords(p) }
      setDrawing(drag.stroke)
    }
    if (tool === 'eraser') erase(document.elementFromPoint(e.clientX, e.clientY))
  }
  function reset() {
    gesture.current = null
    setDrawing(undefined)
    setMoving(undefined)
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current
    if (!drag || drag.pointer !== e.pointerId) return
    reset()
    if (tool === 'laser') laser.release()
    if (drag.stroke) onChange({ strokes: [...strokes, drag.stroke] })
    if (drag.note) {
      if (moving) updateNote(moving)
      else if (!drag.corner) edit(drag.note)
    } else if (tool === 'select' && !editing) {
      const p = point(e)
      const dx = p.x - drag.origin.x
      if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(p.y - drag.origin.y)) step(dx < 0 ? 1 : -1)
      else if (presenting && !drag.moved) step(p.x < 25 ? -1 : 1)
    }
  }
  // Keep edge taps on the slide instead of letting touch hit-testing choose a nearby zoom button.
  return (
    <div
      className={'board ' + tool}
      data-laser={activeLaser}
      tabIndex={tool === 'sticky' ? -1 : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        reset()
        laser.clear()
      }}
      onPointerLeave={() => {
        if (!gesture.current) laser.hide()
      }}
    >
      <Page slide={slide} index={index} total={total} />
      <svg viewBox="0 0 1600 900" className="drawing">
        {strokes.map((stroke) => (
          <Ink key={stroke.id} stroke={stroke} />
        ))}
        {drawing && <Ink stroke={drawing} />}
      </svg>
      {notes.map((original) => {
        const note = moving?.id === original.id ? moving : original
        const active = editing === note.id
        const size = noteFontSize(active ? { ...note, fontSize } : note)
        return (
          <div
            key={note.id}
            data-note={note.id}
            role={active ? undefined : 'button'}
            tabIndex={tool === 'select' && !active ? 0 : undefined}
            aria-label={active ? undefined : note.text || 'Edit sticky note'}
            onBlurCapture={(e) => {
              if (active && !e.currentTarget.contains(e.relatedTarget)) finishEdit(note)
            }}
            onKeyDown={(e) => {
              if (active) {
                e.stopPropagation()
                if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) finishEdit(note)
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation()
                e.preventDefault()
                edit(note)
              }
            }}
            className={'postit' + (active ? ' editing' : '')}
            style={noteStyle(note)}
          >
            <Fit size={size} onFit={active ? setFitted : undefined}>
              {active ? draft : note.text}
            </Fit>
            {active && (
              <Textarea
                ref={area}
                value={draft}
                maxLength={160}
                placeholder="Write a note…"
                aria-label="Sticky note"
                onValueChange={setDraft}
              />
            )}
            {active && (
              <div
                ref={menu}
                className="note-menu"
                onPointerDown={(e) => {
                  if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
                }}
              >
                <div className="note-actions">
                  <ColorPalette
                    className="note-swatches"
                    label="Note color"
                    colors={colors}
                    value={note.color}
                    onChange={(color) => updateNote({ ...note, color })}
                  />
                  <Separator decorative className="line" orientation="vertical" />
                  <Button
                    aria-label="Delete note"
                    data-agent-confirm="Delete this note"
                    onClick={() => removeNote(note.id)}
                  >
                    <Trash2 />
                  </Button>
                  <Button className="primary" aria-label="Save note" onClick={() => finishEdit(note)}>
                    <Check />
                  </Button>
                </div>
                <NoteFontSize
                  ref={sizeInput}
                  value={fontSize}
                  fitted={fitted || size}
                  onChange={setFontSize}
                  onEnter={() => area.current?.focus({ preventScroll: true })}
                />
              </div>
            )}
            {tool === 'select' &&
              (active || (!editing && !presenting)) &&
              corners.map((corner) => (
                <span
                  key={corner}
                  className="note-resize"
                  data-resize={corner}
                  role={active ? 'button' : undefined}
                  tabIndex={active ? 0 : undefined}
                  aria-label={active ? 'Resize note ' + corner : undefined}
                  aria-keyshortcuts={active ? 'ArrowUp ArrowDown ArrowLeft ArrowRight' : undefined}
                  title="Drag or use arrow keys to resize"
                  onKeyDown={(e) => {
                    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
                    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
                    if (dx || dy) {
                      e.preventDefault()
                      updateNote(adjustNote(note, dx, dy, corner))
                    }
                  }}
                />
              ))}
          </div>
        )
      })}
      <canvas className="laser-beam" ref={laser.canvas} width={1600} height={900} />
      <span className="laser-tip" ref={laser.tip} aria-hidden="true" hidden />
    </div>
  )
}
