import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { auraStore, openPanel, useAura, type AuraState } from '../store/useAuraStore'

/** A panel over the city. The browser's own dialog keeps the keyboard inside it and closes it on Escape. */
export default function Sheet({ name, title, className, children }: { name: NonNullable<AuraState['panel']>; title: string; className: string; children: ReactNode }) {
  const open = useAura((s) => s.panel === name)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    else if (!open && el.open) el.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${name}-title`}
      onClose={() => {
        // One panel can lead straight to another.
        if (auraStore.get().panel === name) openPanel(null)
      }}
      // A click on the dialog itself, not its contents, is a click outside the panel.
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close()
      }}
      className={`m-auto max-h-[94dvh] overflow-hidden rounded-3xl border border-ivory/20 bg-umber p-0 font-body text-ivory shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm open:flex ${className}`}
    >
      {open && (
        <div className="flex min-h-0 w-full flex-col">
          <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4 sm:px-7 sm:pt-6">
            <h2 id={`${name}-title`} className="font-display text-2xl font-bold tracking-tight">
              {title}
            </h2>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-ivory/10">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
