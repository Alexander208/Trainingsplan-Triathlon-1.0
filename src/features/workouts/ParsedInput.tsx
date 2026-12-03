import { useState } from 'react'

/**
 * Eingabefeld, das Text frei tippen lässt (z. B. „1:3“ auf dem Weg zu „1:30“)
 * und nach jeder Eingabe den erkannten Wert meldet. Wird ein Wert nicht verstanden,
 * färbt sich der Rand rot.
 */
export function ParsedInput<T>({
  value,
  format,
  parse,
  onChange,
  className = '',
  ...rest
}: {
  value: T | undefined
  format: (v: T | undefined) => string
  parse: (text: string) => T | undefined
  onChange: (v: T | undefined) => void
  className?: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(() => format(value))
  const invalid = text.trim() !== '' && parse(text) === undefined
  return (
    <input
      {...rest}
      value={text}
      aria-invalid={invalid || undefined}
      className={`${className} ${invalid ? '!border-red-500' : ''}`}
      onChange={(e) => {
        setText(e.target.value)
        onChange(parse(e.target.value))
      }}
      onBlur={() => {
        // Beim Verlassen ordentlich formatieren (z. B. „90s“ → „1:30“)
        const v = parse(text)
        if (v !== undefined) setText(format(v))
      }}
    />
  )
}
