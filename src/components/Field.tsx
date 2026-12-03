import type { ReactNode } from 'react'

/** Beschriftetes Formularfeld (Label oben, optional Einheit und Hinweis). */
export function Field({ label, unit, hint, children }: { label: string; unit?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">
        {label}
        {unit && <span className="font-normal text-slate-400"> ({unit})</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  )
}
