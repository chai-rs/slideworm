import { useEffect, useState, type ReactNode } from 'react'
import { Check, FileUp, Files, Plus, Trash2, X, Presentation, Printer } from 'lucide-react'
import { Button } from '@ui-sdk/react/button'
import {
  Dialog as SdkDialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { FileInputDropzone, FileInputTrigger } from '@ui-sdk/react/file-input'
import { Input } from '@ui-sdk/react/input'
import { Textarea } from '@ui-sdk/react/textarea'
import { library, removeDeck } from './storage'
import type { Content, Deck, Slide } from './model'

export function Dialog({
  title,
  close,
  busy,
  children,
}: {
  title?: string
  close: () => void
  busy: boolean
  children: ReactNode
}) {
  return (
    <SdkDialog
      open={!!title}
      dismissible={!busy}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="app-dialog" initialFocus="[data-initial-focus]">
        <div className="modal">
          <div className="modal-heading">
            <DialogTitle>{title}</DialogTitle>
            <DialogClose aria-label="Close" disabled={busy}>
              <X />
            </DialogClose>
          </div>
          {children}
        </div>
      </DialogContent>
    </SdkDialog>
  )
}

export function Import({ busy, error }: { busy: string; error: string }) {
  return (
    <>
      <FileInputDropzone>
        <FileInputTrigger className="drop" aria-label="Choose presentation files">
          <FileUp />
          <b>{busy || 'Drop files or browse'}</b>
          <small>{busy ? 'Converting…' : '50 MB total · 120 pages max'}</small>
        </FileInputTrigger>
      </FileInputDropzone>
      {error && <p role="alert">{error}</p>}
      <DialogDescription className="formats">PDF, PPTX, DOCX, MD, TXT, JPG, PNG, WebP</DialogDescription>
    </>
  )
}

export function SlideForm({
  slide,
  creatingDeck,
  submit,
  close,
  remove,
}: {
  slide?: Slide
  creatingDeck: boolean
  submit: (page: Content) => void
  close: () => void
  remove?: () => void
}) {
  const [title, setTitle] = useState(slide?.title ?? '')
  const [body, setBody] = useState(slide?.body ?? '')
  const [confirm, setConfirm] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit({ title: title.trim(), body: body.trim() })
      }}
    >
      <Field>
        <FieldLabel>Page title</FieldLabel>
        <Input
          data-initial-focus=""
          autoFocus
          maxLength={84}
          placeholder="Your main idea"
          value={title}
          onValueChange={setTitle}
        />
      </Field>
      <Field>
        <FieldLabel>Body</FieldLabel>
        <Textarea
          rows={6}
          maxLength={310}
          value={body}
          placeholder="Add a few details"
          onValueChange={setBody}
        />
      </Field>
      <div className="row">
        {remove && (
          <Button
            className="danger"
            data-agent-confirm={confirm ? 'Delete this page and its annotations' : undefined}
            type="button"
            onClick={() => (confirm ? remove() : setConfirm(true))}
          >
            {confirm ? (
              'Confirm delete'
            ) : (
              <>
                <Trash2 /> Delete
              </>
            )}
          </Button>
        )}
        <Button className="secondary" type="button" onClick={close}>
          Cancel
        </Button>
        <Button className="primary" type="submit" disabled={!title.trim() && !body.trim()}>
          {creatingDeck ? 'Create deck' : slide ? 'Save' : 'Add page'}
        </Button>
      </div>
    </form>
  )
}

export function Decks({
  deck,
  open,
  rename,
  create,
}: {
  deck: Deck
  open: (id: string) => void
  rename: (name: string) => void
  create: () => void
}) {
  const [name, setName] = useState(deck.title)
  const [items, setItems] = useState<Awaited<ReturnType<typeof library>>>([])
  const [pending, setPending] = useState('')
  const [failed, setFailed] = useState(false)
  const [printError, setPrintError] = useState(false)
  useEffect(() => {
    library()
      .then(setItems)
      .catch(() => setFailed(true))
  }, [])
  return (
    <>
      <form
        className="rename"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) rename(name.trim())
        }}
      >
        <Input aria-label="Deck title" maxLength={100} value={name} onValueChange={setName} />
        <Button className="secondary" type="submit" disabled={!name.trim() || name.trim() === deck.title}>
          Rename
        </Button>
      </form>
      <div className="section-label">
        <Files />
        On this device
      </div>
      {failed && <p role="alert">Browser storage is unavailable.</p>}
      <div className="library">
        {items.map((item) => (
          <div className="entry" key={item.id}>
            <Button onClick={() => open(item.id)}>
              <Presentation />
              <span>{item.title}</span>
              {item.id === deck.id && <Check />}
            </Button>
            {item.id !== deck.id && item.id !== 'orbit' && (
              <Button
                className="danger"
                aria-label={(pending === item.id ? 'Confirm delete ' : 'Delete ') + item.title}
                data-agent-confirm={pending === item.id ? 'Delete the deck ' + item.title : undefined}
                onClick={async () => {
                  if (pending !== item.id) return setPending(item.id)
                  try {
                    await removeDeck(item.id)
                    setItems(items.filter((i) => i.id !== item.id))
                  } catch {
                    setFailed(true)
                  }
                }}
              >
                {pending === item.id ? 'Confirm delete' : <Trash2 />}
              </Button>
            )}
          </div>
        ))}
      </div>
      {printError && <p role="alert">A page image could not load. Reopen this deck before printing.</p>}
      <div className="library-actions">
        <Button className="secondary" onClick={create}>
          <Plus />
          New deck
        </Button>
        <Button
          className="secondary"
          onClick={async () => {
            const images = Array.from(document.querySelectorAll<HTMLImageElement>('.thumbnails img'))
            for (const image of images) image.loading = 'eager'
            try {
              await Promise.all(images.map((image) => image.decode()))
              await document.fonts.ready
              setPrintError(false)
              window.print()
            } catch {
              setPrintError(true)
            }
          }}
        >
          <Printer />
          Print / Save PDF
        </Button>
      </div>
    </>
  )
}

export function Shortcuts() {
  return (
    <div className="shortcuts">
      {[
        ['Move between pages', '←', '→'],
        ['First / last page', 'Home', 'End'],
        ['Pick up / drop a page', 'Space'],
        ['Present', 'P'],
        ['Leave presentation or tool', 'Esc'],
        ['Select', 'V'],
        ['Laser pointer', 'L'],
        ['Pen', 'D'],
        ['Highlighter', 'H'],
        ['Sticky note', 'S'],
        ['Eraser', 'E'],
        ['Undo / redo', '⌘ or Ctrl', 'Z / ⇧ Z'],
        ['Keyboard shortcuts', '?'],
      ].map(([name, ...keys]) => (
        <div key={name}>
          {name}
          {keys.map((key) => (
            <kbd key={key}>{key}</kbd>
          ))}
        </div>
      ))}
      <p>
        Focus a thumbnail, press Space, then use the arrow keys to reorder. Press Space to drop or Esc to
        cancel. On touchscreens, drag the page number.
      </p>
      <p>
        Press L for the laser. Drag for a short Trail or a fading Trace. Hold Spotlight and scroll to
        resize it. Each press starts at the default size.
      </p>
      <p>
        Click a note to edit text and font size. Drag the note to move it or a corner to resize it. With
        Select, swipe to change pages.
      </p>
    </div>
  )
}
