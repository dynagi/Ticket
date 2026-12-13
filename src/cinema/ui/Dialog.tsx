import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

/** A pop-up. The browser's own <dialog> traps focus, closes on Esc and returns focus afterwards. */
export default function Dialog({ title, onClose, wide = false, stage = false, children }: { title: string; onClose: () => void; wide?: boolean; /** Nothing but its contents, over the 3D picture. */ stage?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={`cinema pointer-events-auto m-auto overflow-y-auto p-0 font-inter text-navy ${stage ? 'max-h-dvh w-[min(100%-1.5rem,max(19rem,(100dvh-13rem)*16/9))] max-w-none bg-transparent backdrop:bg-transparent' : `max-h-[88dvh] w-[calc(100%-2rem)] rounded-[28px] bg-paper shadow-soft backdrop:bg-night/60 backdrop:backdrop-blur-sm ${wide ? 'max-w-4xl' : 'max-w-xl'}`}`}
    >
      <div className={stage ? 'p-1' : 'p-5 sm:p-7'}>
        <div className="flex items-start justify-between gap-4">
          <h2 id={id} className="pt-1.5 font-sora text-2xl font-bold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-lav text-navy transition hover:bg-lav-2"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className={stage ? 'mt-3' : 'mt-4'}>{children}</div>
      </div>
    </dialog>
  )
}
