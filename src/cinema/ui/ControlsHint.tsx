const Key = ({ children }: { children: string }) => (
  <kbd className="grid h-7 min-w-7 place-items-center rounded-lg border border-white/30 bg-white/10 px-1.5 font-sora text-xs font-bold text-white">{children}</kbd>
)

/** How to get around the lobby. Hidden on touch screens, which have no keys, and where the window is short. */
export default function ControlsHint() {
  return (
    <div className="pointer-events-none hidden items-center gap-5 rounded-full bg-[#120a33]/80 px-4 py-1.5 font-inter text-sm text-white/90 pointer-fine:lg:flex [@media(max-height:760px)]:hidden!">
      <span className="flex items-center gap-1.5">
        <Key>←</Key>
        <Key>→</Key> Films
      </span>
      <span className="flex items-center gap-1.5">
        <Key>↑</Key>
        <Key>↓</Key> Sections
      </span>
      <span className="flex items-center gap-1.5">
        <Key>Enter</Key> Open
      </span>
      <span className="flex items-center gap-1.5">
        <Key>W A S D</Key> Walk
      </span>
      <span>Drag to look</span>
    </div>
  )
}
