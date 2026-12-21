import { Field, FieldLabel } from '@ui-sdk/react/field'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input'
import { Toggle } from '@ui-sdk/react/toggle'
import { Minus, Plus, Type } from 'lucide-react'
import type { Ref } from 'react'

type Props = {
  ref: Ref<HTMLInputElement>
  value?: number
  fitted: number
  onChange: (size?: number) => void
  onEnter: () => void
}

const min = 8
const max = 120
const limit = (n: number) => Math.max(min, Math.min(max, Math.round(n)))

// Saving a note can unmount the input before its blur event commits an out-of-range value.
export function committedSize(input: HTMLInputElement | null, value?: number) {
  const text = input?.value.trim()
  return text && Number.isFinite(Number(text)) ? limit(Number(text)) : value
}

export function NoteFontSize({ ref, value, fitted, onChange, onEnter }: Props) {
  const current = value ?? fitted
  return (
    <Field className="note-font">
      <FieldLabel title="Text shrinks to fit if the note is too small">
        <Type />
        {value && fitted < value ? 'Fits ' + fitted : 'Size'}
      </FieldLabel>
      <NumberInput
        min={min}
        max={max}
        smallStep={1}
        value={value ?? null}
        onValueChange={(next, { reason }) => {
          // Buttons move by two, but typing and arrow keys keep odd sizes available.
          if (reason === 'increment-press') onChange(limit(current + 2))
          else if (reason === 'decrement-press') onChange(limit(current - 2))
          else onChange(next === null ? undefined : limit(next))
        }}
      >
        <NumberInputGroup className="size-stepper">
          <NumberInputDecrement aria-label="Decrease font size" disabled={current <= min}>
            <Minus />
          </NumberInputDecrement>
          <NumberInputControl
            ref={ref}
            inputMode="numeric"
            role="spinbutton"
            aria-label="Font size"
            aria-valuenow={limit(current)}
            aria-valuetext={value === undefined ? 'Auto, ' + fitted : undefined}
            aria-valuemin={min}
            aria-valuemax={max}
            title="Font size on a 1600 × 900 page"
            placeholder={String(current)}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (!value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault()
                onChange(limit(current + (e.key === 'ArrowUp' ? 1 : -1)))
              }
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) onEnter()
            }}
          />
          <NumberInputIncrement aria-label="Increase font size" disabled={current >= max}>
            <Plus />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
      <Toggle
        className="auto-size"
        aria-label="Auto font size"
        title="Adjust font size to the note and its text"
        pressed={value === undefined}
        onPressedChange={(auto) => onChange(auto ? undefined : limit(current))}
      >
        Auto
      </Toggle>
    </Field>
  )
}
