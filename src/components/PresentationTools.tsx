import { useEffect, useState } from 'react'
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle'
import { Toolbar, ToolbarButton, ToolbarSeparator } from '@ui-sdk/react/toolbar'
import { Eraser, Highlighter, Laser, MousePointer2, PenLine, Redo2, StickyNote, Undo2 } from 'lucide-react'
import type { LaserMode, Tool } from '../model'
import { ColorPalette } from './ColorPalette'

export const tools = [
  ['select', 'Select', 'V', MousePointer2],
  ['laser', 'Laser pointer', 'L', Laser],
  ['pen', 'Pen', 'D', PenLine],
  ['highlighter', 'Highlighter', 'H', Highlighter],
  ['sticky', 'Sticky note', 'S', StickyNote],
  ['eraser', 'Eraser', 'E', Eraser],
] as const

const inks = {
  pen: { Black: '#1f1f22', Red: '#ee3d24', Blue: '#305fee', Green: '#138844', White: '#ffffff' },
  highlighter: { Lime: '#e4f222', Orange: '#ffdc00', Pink: '#ff6385', Blue: '#51b7ff', Mint: '#61e693' },
}

type Props = {
  hidden: boolean
  tool: Tool
  onToolChange: (tool: Tool) => void
  laserMode: LaserMode
  onLaserModeChange: (mode: LaserMode) => void
  color: string
  onColorChange: (color: string) => void
  undo?: () => void
  redo?: () => void
}

export function PresentationTools({
  hidden,
  tool,
  onToolChange,
  laserMode,
  onLaserModeChange,
  color,
  onColorChange,
  undo,
  redo,
}: Props) {
  const [vertical, setVertical] = useState(false)
  useEffect(() => {
    const layout = matchMedia('(max-height: 530px) and (orientation: landscape)')
    const sync = () => setVertical(layout.matches)
    sync()
    layout.addEventListener('change', sync)
    return () => layout.removeEventListener('change', sync)
  }, [])
  const orientation = vertical ? 'vertical' : 'horizontal'
  return (
    <div id="presentation-tools" className="tools-wrap" hidden={hidden}>
      <Toolbar className="tools" aria-label="Presentation tools" orientation={orientation}>
        <ToggleGroup<Tool>
          className="tool-choices"
          aria-label="Active tool"
          orientation={orientation}
          value={[tool]}
          deselectable={false}
          onValueChange={([value]) => onToolChange(value)}
        >
          {tools.map(([name, label, key, Icon]) => (
            <Toggle
              key={name}
              value={name}
              aria-label={label + ' (' + key + ')'}
              title={label + ' (' + key + ')'}
              aria-keyshortcuts={key}
              className={'tool ' + name}
            >
              <Icon fill={name === 'select' ? 'currentColor' : 'none'} />
              <small>{key}</small>
            </Toggle>
          ))}
        </ToggleGroup>
        <ToolbarSeparator className="line" />
        <ToolbarButton
          aria-label="Undo"
          title="Undo"
          disabled={!undo}
          focusableWhenDisabled={false}
          onClick={undo}
        >
          <Undo2 />
        </ToolbarButton>
        <ToolbarButton
          aria-label="Redo"
          title="Redo"
          disabled={!redo}
          focusableWhenDisabled={false}
          onClick={redo}
        >
          <Redo2 />
        </ToolbarButton>
      </Toolbar>
      {tool === 'laser' && (
        <ToggleGroup<LaserMode>
          aria-label="Laser mode"
          className="laser-modes"
          orientation={orientation}
          value={[laserMode]}
          deselectable={false}
          onValueChange={([mode]) => onLaserModeChange(mode)}
        >
          <Toggle value="trail" title="Drag for a short, fading trail">
            <svg viewBox="0 0 28 20" aria-hidden="true" fill="currentColor">
              <path d="M1 16Q10 2 23 4L23 8Q12 5 1 16" />
              <circle cx="23" cy="6" r="4" stroke="white" />
            </svg>
            Trail
          </Toggle>
          <Toggle value="trace" title="Draw a line that fades after you release">
            <svg viewBox="0 0 28 20" aria-hidden="true" fill="none" stroke="currentColor">
              <path d="M2 16C20 11 19 0 13 4S6 21 24 11" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="24" cy="11" r="3.5" fill="currentColor" stroke="white" />
            </svg>
            Trace
          </Toggle>
          <Toggle value="spotlight" title="Hold to spotlight. Scroll up to enlarge or down to shrink.">
            <svg viewBox="0 0 28 20" aria-hidden="true">
              <rect x="1" y="1" width="26" height="18" rx="4" fill="#383938" />
              <circle cx="16" cy="9" r="5" fill="white" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            Spotlight
          </Toggle>
        </ToggleGroup>
      )}
      {(tool === 'pen' || tool === 'highlighter') && (
        <ColorPalette
          className={'palette ' + tool}
          label={tool === 'pen' ? 'Pen color' : 'Highlighter color'}
          colors={inks[tool]}
          value={color}
          onChange={onColorChange}
        />
      )}
    </div>
  )
}
