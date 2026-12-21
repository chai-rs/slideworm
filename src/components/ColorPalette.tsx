import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle'
import { Check } from 'lucide-react'

type Props = {
  label: string
  colors: Record<string, string>
  value: string
  onChange: (color: string) => void
  className?: string
}

export function ColorPalette({ label, colors, value, onChange, className }: Props) {
  return (
    <ToggleGroup
      className={className}
      aria-label={label}
      value={[value]}
      deselectable={false}
      onValueChange={([color]) => onChange(color)}
    >
      {Object.entries(colors).map(([name, shade]) => (
        <Toggle
          key={shade}
          value={shade}
          className="swatch"
          aria-label={name}
          title={name}
          style={{ background: shade }}
        >
          {value === shade && <Check />}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}
