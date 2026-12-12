const Key = ({ children }: { children: string }) => (
  <kbd className="grid h-7 min-w-7 place-items-center rounded-lg border border-lav-2 bg-white px-1.5 font-sora text-xs font-bold text-navy shadow-[0_2px_0_var(--color-lav-2)]">
    {children}
  </kbd>
)

/** How to move around in a 3D screen. Hidden on touch screens, which have no keys. */
export default function ControlsHint() {
  return (
    <div className="pointer-events-none hidden items-center gap-4 rounded-full border border-lav-2 bg-white/90 px-4 py-2 font-inter text-sm text-muted shadow-soft backdrop-blur-md pointer-fine:md:flex">
      <span className="flex gap-1">
        {['W', 'A', 'S', 'D'].map((k) => (
          <Key key={k}>{k}</Key>
        ))}
      </span>
      <span>Drag mouse to look</span>
      <span className="flex items-center gap-2">
        <Key>Esc</Key> Back
      </span>
    </div>
  )
}
