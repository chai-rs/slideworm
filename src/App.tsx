'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@ui-sdk/react/button'
import { FileInput, FileInputDropzone } from '@ui-sdk/react/file-input'
import { Separator } from '@ui-sdk/react/separator'
import { Textarea } from '@ui-sdk/react/textarea'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleHelp,
  CloudOff,
  HardDrive,
  Maximize,
  Minus,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  PencilRuler,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Upload,
  X,
  Pause,
} from 'lucide-react'
import { demoDeck, makeDeck, makeSlide, type Deck, type LaserMode, type Slide, type Tool } from './model'
import { loadDeck, resumeDeck, saveDeck } from './storage'
import { extensions, importDeck } from './import'
import { Board } from './Board'
import { PageList } from './components/PageList'
import { Decks, Dialog, Import, Shortcuts, SlideForm } from './Dialogs'
import { PresentationTools, tools } from './components/PresentationTools'

const dialogs = {
  import: 'Import files',
  decks: 'My decks',
  new: 'New deck',
  add: 'Add page',
  edit: 'Edit page',
  help: 'Keyboard shortcuts',
  delete: 'Delete page?',
  notes: 'Speaker notes',
}
type Modal = keyof typeof dialogs
type Snapshot = { deck: Deck; index: number }
const hint = (label: string) => ({ 'aria-label': label, title: label })

function Clock() {
  const [seconds, setSeconds] = useState(0)
  const [start, setStart] = useState(0)
  useEffect(() => {
    if (!start) return
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250)
    return () => clearInterval(timer)
  }, [start])
  return (
    <div className="clock">
      <Button
        {...hint(start ? 'Pause timer' : 'Start timer')}
        onClick={() => setStart(start ? 0 : Date.now() - seconds * 1000)}
      >
        {start ? <Pause /> : <Timer />}
        {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
      </Button>
      {(!!seconds || !!start) && (
        <Button
          {...hint('Reset timer')}
          onClick={() => {
            setSeconds(0)
            setStart(0)
          }}
        >
          <RotateCcw />
        </Button>
      )}
    </div>
  )
}

function Logo() {
  return (
    <div className="logo">
      <img src="/worm.svg" alt="Slideworm" />
      <span aria-hidden="true" />
    </div>
  )
}

export function App() {
  const [deck, setDeck] = useState<Deck | null>()
  const [saved, setSaved] = useState<'saving' | 'saved' | 'error'>('saving')
  const [index, setIndex] = useState(0)
  const [tool, setTool] = useState<Tool>('select')
  const [laserMode, setLaserMode] = useState<LaserMode>('trail')
  const [pen, setPen] = useState('#1f1f22')
  const [marker, setMarker] = useState('#e4f222')
  const [modal, setModal] = useState<Modal>()
  const [zoom, setZoom] = useState(100)
  const [collapsed, setCollapsed] = useState(false)
  const [present, setPresent] = useState(false)
  const [toolbarOpen, setToolbarOpen] = useState(false)
  const [quiet, setQuiet] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const past = useRef<Snapshot[]>([])
  const future = useRef<Snapshot[]>([])
  const fade = useRef(0)
  const active = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const slide = deck?.slides[index]
  const last = (deck?.slides.length ?? 0) - 1
  const color = tool === 'highlighter' ? marker : pen

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline mode unavailable'))
    }
    resumeDeck()
      .then(setDeck)
      .catch(() => {
        setSaved('error')
        setDeck(null)
      })
    const full = () => {
      if (!document.fullscreenElement) setPresent(false)
    }
    document.addEventListener('fullscreenchange', full)
    return () => document.removeEventListener('fullscreenchange', full)
  }, [])
  useLayoutEffect(() => {
    if (!deck) return
    document.title = deck.title + ' · Slideworm'
    let current = true
    setSaved('saving')
    saveDeck(deck)
      .then(() => {
        if (current) setSaved('saved')
      })
      .catch(() => {
        if (current) setSaved('error')
      })
    return () => {
      current = false
    }
  }, [deck])
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const el = viewport.current
    if (el) el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2)
  }, [index, present, zoom, collapsed, deck?.id])
  useEffect(() => {
    if (!deck || saved === 'saved') return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [deck, saved])

  function jump(to: number) {
    setIndex(Math.min(last, Math.max(0, to)))
    setZoom(100)
  }
  function change(updated: Deck, to = index) {
    if (!deck) return
    past.current.push({ deck, index })
    if (past.current.length > 60) past.current.shift()
    future.current = []
    setDeck(updated)
    setIndex(to)
  }
  function patch(content: Partial<Slide>) {
    if (!deck) return
    change({ ...deck, slides: deck.slides.map((s, i) => (i === index ? { ...s, ...content } : s)) })
  }
  function undo(redo = false) {
    if (!deck) return
    const item = (redo ? future : past).current.pop()
    if (!item) return
    const destination = redo ? past : future
    destination.current.push({ deck, index })
    setDeck(item.deck)
    setIndex(item.index)
  }
  function close() {
    if (!busy) setModal(undefined)
    setError('')
  }
  function open(next: Deck) {
    past.current = []
    future.current = []
    setDeck(next)
    setIndex(0)
    setZoom(100)
    setTool('select')
    setModal(undefined)
    setError('')
  }
  function remove() {
    if (!deck || last < 1) return
    change({ ...deck, slides: deck.slides.filter((_, i) => i !== index) }, Math.min(index, last - 1))
    close()
  }
  async function read(files: File[]) {
    if (!files.length || busy) return
    setError('')
    setModal('import')
    setBusy('Reading…')
    try {
      const next = await importDeck(files, setBusy)
      open(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed. Please try another file.')
    } finally {
      setBusy('')
    }
  }
  function wake(event?: PointerEvent) {
    if (quiet) {
      // A fast click can arrive before React commits the first pointer move.
      flushSync(() => setQuiet(false))
      // Touch can start on the page but finish on a control that just appeared.
      if (
        event?.type === 'pointerdown' &&
        viewport.current?.contains(event.target as Node) &&
        !viewport.current.contains(document.elementFromPoint(event.clientX, event.clientY))
      )
        event.stopPropagation()
    }
    clearTimeout(fade.current)
    fade.current = window.setTimeout(() => setQuiet(true), 2800)
  }
  function presentDeck() {
    setZoom(100)
    setToolbarOpen(false)
    setPresent(true)
    wake()
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  function exit() {
    setPresent(false)
    clearTimeout(fade.current)
    setQuiet(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        !deck ||
        modal ||
        e.isComposing ||
        (e.target as HTMLElement)?.closest('input,textarea,[contenteditable]')
      )
        return
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault()
          undo(e.shiftKey)
        }
        return
      }
      if (e.altKey) return
      const choice = tools.find((t) => t[2] === e.key.toUpperCase())
      if (choice) {
        setTool(choice[0])
        if (present) wake()
        return
      }
      switch (e.key) {
        case ' ':
          if ((e.target as HTMLElement)?.closest(present ? '.tools-wrap button, .toolbar-toggle' : 'button'))
            return
          jump(index + 1)
          break
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          jump(index + 1)
          break
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          jump(index - 1)
          break
        case 'Home':
          jump(0)
          break
        case 'End':
          jump(last)
          break
        case 'p':
        case 'P':
          if (!present) presentDeck()
          break
        case 'Escape':
          if (present) exit()
          else setTool('select')
          break
        case '?':
          setModal('help')
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (deck === undefined) return <div className="loading">Opening Slideworm…</div>
  const nav = (
    <div className="nav">
      <Button {...hint('Previous page')} disabled={!index} onClick={() => jump(index - 1)}>
        <ChevronLeft />
      </Button>
      <span aria-live="polite">
        {index + 1} <b>/</b> <span>{last + 1}</span>
      </span>
      <Button {...hint('Next page')} disabled={index === last} onClick={() => jump(index + 1)}>
        <ChevronRight />
      </Button>
    </div>
  )
  return (
    <FileInput
      aria-label="Presentation files"
      accept={extensions.map((ext) => '.' + ext)}
      multiple
      value={[]}
      disabled={!!busy || present || (!!modal && modal !== 'import')}
      onValueChange={(files, { rejected }) => {
        if (!rejected.length) void read(files)
      }}
      onReject={([first]) => {
        setModal('import')
        setError('Unsupported file type: ' + first.file.name)
      }}
    >
      <main
        className={
          deck
            ? [present ? 'present' : '', quiet ? 'quiet' : '', collapsed ? 'collapsed' : ''].join(' ')
            : 'welcome'
        }
        onPointerMove={present ? wake : undefined}
        onPointerDownCapture={present ? wake : undefined}
      >
        {!deck && (
          <>
            <header>
              <Logo />
              <div className="local">
                <HardDrive /> Files stay on this device
              </div>
            </header>
            <section className="start">
              <div>
                <img src="/start.webp" width="1140" height="760" alt="" draggable={false} />
                <h1>Create your first deck</h1>
                <p>Drop files anywhere or start from scratch.</p>
                <div className="start-actions">
                  <Button className="primary" onClick={() => setModal('import')}>
                    <Upload /> Import files
                  </Button>
                  <Button className="secondary" onClick={() => setModal('new')}>
                    <Plus /> New deck
                  </Button>
                </div>
                <Button className="open-sample" onClick={() => open(demoDeck())}>
                  <Play /> Open sample deck
                </Button>
                {saved === 'error' && (
                  <p role="alert">Could not open local storage. Changes may not be saved.</p>
                )}
              </div>
            </section>
          </>
        )}
        {deck && !present && (
          <header>
            <Logo />
            <Separator decorative className="line" orientation="vertical" />
            <Button className="switch" {...hint('My decks')} onClick={() => setModal('decks')}>
              <span>{deck.title}</span>
              <ChevronDown />
            </Button>
            <div
              className={'status ' + saved}
              title={saved === 'error' ? 'Could not save in this browser' : 'Saved on this device'}
              aria-live="polite"
            >
              {saved === 'error' ? <CloudOff /> : <CircleCheck />}
              <span>{saved === 'error' ? 'Not saved' : saved === 'saving' ? 'Saving…' : 'Saved'}</span>
            </div>
            <div className="actions">
              <Button className="import" {...hint('Import files')} onClick={() => setModal('import')}>
                <Upload />
              </Button>
              <Button className="primary" {...hint('Present (P)')} onClick={presentDeck}>
                <Play fill="currentColor" />
                <span>Present</span>
              </Button>
            </div>
          </header>
        )}
        {deck && slide && !present && (
          <aside>
            <div className="pages-title">
              Pages <span>{last + 1}</span>
              <Button {...hint('Hide pages')} onClick={() => setCollapsed(true)}>
                <PanelLeftClose />
              </Button>
            </div>
            <PageList
              key={deck.id}
              pages={deck.slides}
              current={slide}
              activeRef={active}
              onSelect={jump}
              onReorder={(slides) => change({ ...deck, slides }, slides.indexOf(slide))}
            >
              {slide.demo === undefined && (
                <div className="thumb-tools">
                  {!slide.image && (
                    <Button {...hint('Edit page')} onClick={() => setModal('edit')}>
                      <Pencil />
                    </Button>
                  )}
                  {!!last && (
                    <Button {...hint('Delete page')} onClick={() => setModal('delete')}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              )}
            </PageList>
            <Button
              className="add secondary"
              {...hint('Add page')}
              disabled={last >= 119}
              onClick={() => setModal('add')}
            >
              <Plus />
              <span>Add page</span>
            </Button>
          </aside>
        )}
        {slide && (
          <section className="workspace">
            {!present && collapsed && (
              <Button className="reopen" {...hint('Show pages')} onClick={() => setCollapsed(false)}>
                <PanelLeftOpen />
              </Button>
            )}
            <PresentationTools
              hidden={present && !toolbarOpen}
              tool={tool}
              onToolChange={setTool}
              laserMode={laserMode}
              onLaserModeChange={setLaserMode}
              color={color}
              onColorChange={tool === 'pen' ? setPen : setMarker}
              undo={past.current.length ? () => undo() : undefined}
              redo={future.current.length ? () => undo(true) : undefined}
            />
            <div className="viewport" ref={viewport}>
              <div className="sheet-holder" style={{ '--zoom': zoom / 100 } as CSSProperties}>
                <Board
                  key={slide.id}
                  slide={slide}
                  index={index}
                  total={last + 1}
                  tool={tool}
                  laserMode={laserMode}
                  color={color}
                  select={() => setTool('select')}
                  onChange={patch}
                  step={(by) => jump(index + by)}
                  presenting={present}
                />
              </div>
            </div>
            {present ? (
              <div className="show-controls">
                <Button
                  className="toolbar-toggle"
                  {...hint(toolbarOpen ? 'Hide toolbar' : 'Show toolbar')}
                  aria-expanded={toolbarOpen}
                  aria-controls="presentation-tools"
                  onClick={(event) => {
                    // Return Space to page navigation after a pointer click, but keep keyboard focus.
                    if (event.detail) event.currentTarget.blur()
                    setToolbarOpen(!toolbarOpen)
                    wake()
                  }}
                >
                  <PencilRuler />
                  {toolbarOpen ? <ChevronDown /> : <ChevronUp />}
                </Button>
                <Separator decorative className="line" orientation="vertical" />
                {nav}
                <Separator decorative className="line" orientation="vertical" />
                <Button {...hint('Exit presentation')} onClick={exit}>
                  <X />
                </Button>
              </div>
            ) : (
              <footer>
                <div className="foot-left">
                  <Button {...hint('Speaker notes')} onClick={() => setModal('notes')}>
                    <NotebookPen />
                    <span>Speaker notes</span>
                  </Button>
                  <Separator decorative className="line" orientation="vertical" />
                  <Clock />
                </div>
                {nav}
                <div className="foot-right">
                  <Button {...hint('Zoom out')} disabled={zoom <= 50} onClick={() => setZoom(zoom - 10)}>
                    <Minus />
                  </Button>
                  <Button className="zoom" {...hint('Reset zoom')} onClick={() => setZoom(100)}>
                    {zoom}%
                  </Button>
                  <Button {...hint('Zoom in')} disabled={zoom >= 200} onClick={() => setZoom(zoom + 10)}>
                    <Plus />
                  </Button>
                  <Button
                    {...hint('Fit to window')}
                    onClick={() => {
                      setZoom(100)
                      setCollapsed(!collapsed)
                    }}
                  >
                    <Maximize />
                  </Button>
                  <Separator decorative className="line" orientation="vertical" />
                  <Button {...hint('Keyboard shortcuts')} onClick={() => setModal('help')}>
                    <CircleHelp />
                  </Button>
                </div>
              </footer>
            )}
          </section>
        )}
        {!modal && !present && (
          <FileInputDropzone target="document" className="drag-cover">
            <Upload />
            Drop to import a deck
          </FileInputDropzone>
        )}
        <Dialog title={modal && dialogs[modal]} busy={!!busy} close={close}>
          {modal === 'import' && <Import busy={busy} error={error} />}
          {modal === 'help' && <Shortcuts />}
          {modal === 'decks' && deck && (
            <>
              <Decks
                deck={deck}
                rename={(title) => {
                  change({ ...deck, title })
                  close()
                }}
                create={() => setModal('new')}
                open={async (id) => {
                  try {
                    open(await loadDeck(id))
                  } catch {
                    setError('Could not open that deck.')
                  }
                }}
              />
              {error && <p role="alert">{error}</p>}
            </>
          )}
          {modal === 'delete' && (
            <>
              <p>Remove page {index + 1} and its annotations from this deck?</p>
              <div className="row">
                <Button className="secondary" onClick={close}>
                  Cancel
                </Button>
                <Button
                  className="primary"
                  data-agent-confirm="Delete this page and its annotations"
                  onClick={remove}
                >
                  Delete page
                </Button>
              </div>
            </>
          )}
          {(modal === 'add' || modal === 'edit' || modal === 'new') && (
            <SlideForm
              slide={modal === 'edit' ? slide : undefined}
              creatingDeck={modal === 'new'}
              close={close}
              remove={modal === 'edit' && last ? remove : undefined}
              submit={(content) => {
                if (modal === 'edit') patch(content)
                else if (modal === 'new') open(makeDeck(content.title || 'Untitled deck', [content]))
                else if (deck) {
                  const slides = deck.slides.slice()
                  slides.splice(index + 1, 0, makeSlide(content))
                  change({ ...deck, slides }, index + 1)
                }
                close()
              }}
            />
          )}
          {modal === 'notes' && slide && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                patch({ speaker: String(new FormData(e.currentTarget).get('speaker')) })
                close()
              }}
            >
              <p>Page {index + 1} · Hidden during presentation</p>
              <Textarea
                aria-label="Speaker notes"
                data-initial-focus=""
                name="speaker"
                defaultValue={slide.speaker}
                rows={7}
                placeholder="What do you want to say?"
              />
              <div className="row">
                <Button type="button" className="secondary" onClick={close}>
                  Cancel
                </Button>
                <Button className="primary" type="submit">
                  Save notes
                </Button>
              </div>
            </form>
          )}
        </Dialog>
      </main>
    </FileInput>
  )
}
