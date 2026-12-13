import type { ButtonHTMLAttributes, ReactNode } from 'react'

const base = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 font-semibold transition disabled:opacity-50'

export const btn = {
  primary: `${base} bg-grape text-white shadow-soft hover:bg-grape-dark`,
  sun: `${base} bg-sun text-night shadow-soft hover:bg-[#ffd975]`,
  light: `${base} border border-lav-2 bg-paper text-navy hover:border-grape hover:text-link`,
}

/** A choice in a row of filters; pressed when it is the one in use. */
export function FilterPill({ active, children, ...rest }: { active: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...rest}
      className={`min-h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium transition ${
        active ? 'border-grape bg-grape text-white' : 'border-lav-2 bg-paper text-navy hover:border-grape'
      }`}
    >
      {children}
    </button>
  )
}

export const Chip = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full border border-lav-2 bg-paper px-3 py-1 text-sm font-medium text-navy">{children}</span>
)

/** Grey block that stands in for content while it loads. */
export const Skeleton = ({ className }: { className: string }) => (
  <div aria-hidden="true" className={`animate-pulse rounded-card bg-lav-2/70 ${className}`} />
)

export const Page = ({ children, className = '', as: Tag = 'main' }: { children: ReactNode; className?: string; as?: 'main' | 'div' }) => (
  <Tag className={`mx-auto w-full max-w-[84rem] px-4 pb-16 pt-6 sm:px-8 sm:pt-10 ${className}`}>{children}</Tag>
)

/** Shown when an address points at a city, film or show that doesn't exist (any more). */
export const NotHere = ({ title, children }: { title: string; children: ReactNode }) => (
  <Page>
    <div className="mx-auto max-w-lg rounded-[28px] bg-lav p-8 text-center">
      <h1 className="font-sora text-2xl font-bold">{title}</h1>
      <div className="mt-3 text-muted">{children}</div>
    </div>
  </Page>
)

const compact = new Intl.NumberFormat('en-IN')
export const count = (n: number) => compact.format(n)
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`
export const runtime = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`
export const longDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
