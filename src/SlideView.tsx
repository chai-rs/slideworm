import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight, Check, Files, MessagesSquare, ListChecks, Users, Sparkles, Globe2 } from 'lucide-react'
import { noteBounds, noteFontSize, type Media, type Note, type Slide, type Stroke } from './model'

export type PageProps = { slide: Slide; index: number; total: number }

function Orbit() {
  return (
    <div className="orbit">
      <svg viewBox="0 0 50 42" aria-hidden="true">
        <circle cx="25" cy="21" r="17" />
        <ellipse
          cx="25"
          cy="21"
          rx="25"
          ry="8"
          transform="rotate(-32 25 21)"
          stroke="#f9f9f2"
          strokeWidth="5"
          fill="none"
        />
        <ellipse
          cx="25"
          cy="21"
          rx="25"
          ry="8"
          transform="rotate(-32 25 21)"
          stroke="black"
          strokeWidth="2.5"
          fill="none"
        />
      </svg>
      Orbit
    </div>
  )
}
function Demo({ page, index, total }: { page: number; index: number; total: number }) {
  if (page === 0)
    return (
      <div className="cover">
        <Orbit />
        <h1>
          One space.
          <br />
          <em>Full focus.</em>
        </h1>
        <p>
          A shared workspace for teams
          <br />
          that move fast.
        </p>
        <div className="caption">
          <i />
          Seed pitch deck <span>/</span> 2026
        </div>
        <img
          className="astronaut"
          draggable={false}
          src="/orbit.webp"
          alt="An astronaut drifting in front of a lime-green sun"
        />
      </div>
    )
  const section = [
    '',
    'The problem',
    'The solution',
    'Traction',
    'Business model',
    'Go to market',
    'The ask',
    'Contact',
  ][page]
  return (
    <div className={'sample page-' + page}>
      <div className="caption">
        <i />
        {section}
      </div>
      {page === 1 && (
        <>
          <h1>
            Work is
            <br />
            <em>scattered.</em>
          </h1>
          <p>
            Decisions get buried in chat.
            <br />
            Tasks live in another tab.
            <br />
            The team loses the thread.
          </p>
          <img className="chaos" draggable={false} src="/chaos.webp" alt="An inbox in chaos" />
        </>
      )}
      {page === 2 && (
        <>
          <h1>
            Meet <em>Orbit.</em>
          </h1>
          <p>Everything a project needs, in one place.</p>
          <div className="diagram">
            <svg viewBox="0 0 800 180">
              <path
                d="M80 100Q160 10 400 90T728 95 M400 42L400 100"
                stroke="currentColor"
                strokeWidth="3"
                fill="none"
                strokeDasharray="8 5"
              />
            </svg>
            <div>
              <MessagesSquare />
              Chat
            </div>
            <div>
              <Files />
              Docs
            </div>
            <div>
              <ListChecks />
              Tasks
            </div>
            <strong>
              <Orbit />
            </strong>
          </div>
        </>
      )}
      {page === 3 && (
        <>
          <h1>
            Teams are
            <br />
            <em>sticking.</em>
          </h1>
          <p>
            <b>1,200</b> active teams
            <br />
            <b>92%</b> retained after 90 days
          </p>
          <div className="chart">
            <small>Active teams</small>
            <svg viewBox="0 0 380 250">
              {[30, 80, 130, 180, 230].map((y) => (
                <path key={y} d={'M0 ' + y + 'h375'} stroke="#191919" opacity=".18" strokeDasharray="4" />
              ))}
              <path
                d="M0 226 60 216 120 197 180 172 240 136 300 90 365 14V230H0Z"
                fill="var(--accent)"
                opacity=".58"
              />
              <path
                d="M0 226 60 216 120 197 180 172 240 136 300 90 365 14"
                stroke="var(--accent-ink)"
                fill="none"
                strokeWidth="6"
              />
              <circle
                cx="365"
                cy="14"
                r="9"
                fill="var(--accent)"
                stroke="var(--accent-ink)"
                strokeWidth="4"
              />
            </svg>
            <small>
              Jan <span>Jun</span>
            </small>
          </div>
        </>
      )}
      {page === 4 && (
        <>
          <h1>
            Start free. <em>Grow together.</em>
          </h1>
          <div className="plans">
            <div>
              Free<strong>$0</strong>
              <span>
                <Check />
                One project for up to 5 people
              </span>
            </div>
            <div>
              Team
              <strong>
                $12 <small>/ seat per month</small>
              </strong>
              <span>
                <Check />
                Unlimited projects and history
              </span>
            </div>
          </div>
        </>
      )}
      {page === 5 && (
        <>
          <h1>
            From team <em>to company.</em>
          </h1>
          <div className="steps">
            <div>
              <Users />
              <strong>Start small</strong>Partner with design teams.
            </div>
            <div>
              <Sparkles />
              <strong>Prove value</strong>Run one launch in Orbit.
            </div>
            <div>
              <Globe2 />
              <strong>Expand</strong>Invite every department.
            </div>
          </div>
        </>
      )}
      {page === 6 && (
        <>
          <h1>
            Raising <em>$2M.</em>
          </h1>
          <p>18 months to grow from 1,200 to 5,000 active teams.</p>
          <div className="allocation">
            <div>55% Product</div>
            <div>30% Sales</div>
            <div>15% Ops</div>
          </div>
        </>
      )}
      {page === 7 && (
        <>
          <Orbit />
          <h1>
            Let’s <em>talk.</em>
          </h1>
          <p>
            hello@orbit.example <ArrowUpRight />
          </p>
          <img className="astronaut" draggable={false} src="/orbit.webp" alt="Astronaut" />
        </>
      )}
      <div className="folio">
        {page !== 7 && <Orbit />}
        <span>
          {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
      </div>
    </div>
  )
}

function Photo({ media }: { media: Media }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(new Blob([media.bytes], { type: media.type }))
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [media])
  return url ? <img src={url} draggable={false} loading="lazy" alt="Imported page" /> : null
}

export function Fit({
  children,
  size,
  onFit,
}: {
  children: ReactNode
  size?: number
  onFit?: (size: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const box = el.parentElement!
    if (size) box.style.setProperty('--note-font', size / 16 + 'cqw')
    function fit() {
      const style = getComputedStyle(box)
      const height =
        box.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      if (height <= 0) return
      let ratio = 1
      box.style.setProperty('--fit', '1')
      if (el.getBoundingClientRect().height > height + 0.5) {
        let low = 0,
          high = 1
        for (let i = 0; i < 8; i++) {
          ratio = (low + high) / 2
          box.style.setProperty('--fit', String(ratio))
          if (el.getBoundingClientRect().height > height + 0.5) high = ratio
          else low = ratio
        }
        ratio = Math.max(low, 1 / 256)
        box.style.setProperty('--fit', String(ratio))
      }
      if (size) onFit?.(Math.max(1, Math.round(size * ratio)))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    document.fonts.ready.then(() => {
      if (el.isConnected) fit()
    })
    return () => observer.disconnect()
  }, [children, size, onFit])
  return (
    <div className="fit" ref={ref}>
      {children}
    </div>
  )
}

export function Page({ slide, index, total }: PageProps) {
  const { title, body, demo, image } = slide
  const words = !!(title || body)
  const density = body.length + title.length * 2 + body.split('\n').length * 18
  const scale = image ? 0.75 : 1
  const style = {
    '--heading':
      Math.min(!body ? 8.6 : 6.6, Math.max(3.3, 52 / Math.sqrt(title.length || 1))) * scale + 'cqw',
    '--body': Math.min(3.25, Math.max(1.9, 46 / Math.sqrt(density))) * scale + 'cqw',
  } as CSSProperties
  return (
    <div className="paper">
      {demo !== undefined ? (
        <Demo page={demo} index={index} total={total} />
      ) : (
        <div className={'content ' + (image ? (words ? 'split' : 'photo') : '')} style={style}>
          {words && (
            <Fit>
              {title && <h1>{title}</h1>}
              {body && <p>{body}</p>}
            </Fit>
          )}
          {image && <Photo media={image} />}
        </div>
      )}
    </div>
  )
}

export function Ink({ stroke }: { stroke: Stroke }) {
  return (
    <path
      data-stroke={stroke.id}
      d={stroke.path}
      stroke={stroke.color}
      opacity={stroke.translucent ? 0.46 : 1}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  )
}
export function noteStyle(note: Note) {
  const { x, y, width, height } = noteBounds(note)
  return {
    left: x + '%',
    top: y + '%',
    width: width + '%',
    height: height + '%',
    '--paper': note.color,
  } as CSSProperties
}

export const Thumbnail = memo(function Thumbnail({ slide, index, total }: PageProps) {
  return (
    <div className="mini">
      <Page slide={slide} index={index} total={total} />
      <svg viewBox="0 0 1600 900">
        {slide.strokes.map((stroke) => (
          <Ink key={stroke.id} stroke={stroke} />
        ))}
      </svg>
      {slide.notes.map((note) => (
        <div className="postit" key={note.id} style={noteStyle(note)}>
          <Fit size={noteFontSize(note)}>{note.text}</Fit>
        </div>
      ))}
    </div>
  )
})
