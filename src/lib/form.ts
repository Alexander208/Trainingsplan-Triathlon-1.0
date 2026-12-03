/** Gemeinsame Bausteine für Formulare. */

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 dark:border-white/10 dark:bg-white/5 dark:[color-scheme:dark]'

export const btnPrimary =
  'flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500 active:scale-[0.98] disabled:opacity-50'

export const btnGrey =
  'flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-[0.98] disabled:opacity-50 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15'

export const btnDanger =
  'flex items-center justify-center gap-2 rounded-xl bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-500/20 active:scale-[0.98] dark:text-red-300'

/** Text → Zahl ("12,5" und "12.5" erlaubt). Leer oder ≤ 0 = undefined. */
export function parseNum(v: string): number | undefined {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/** Zahl → Text fürs Formular (Komma statt Punkt). */
export function numText(n?: number): string {
  return n == null ? '' : String(n).replace('.', ',')
}

/** Mehrzeiliger Text → Liste ohne leere Zeilen. */
export function lines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}
