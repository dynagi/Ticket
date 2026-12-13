const KEYS: [string[], string][] = [
  [['←', '→'], 'Change film'],
  [['↑', '↓'], 'Change section'],
  [['Enter'], 'Explore the film'],
  [['M'], 'Open this menu'],
  [['W', 'A', 'S', 'D'], 'Walk around'],
  [['Drag'], 'Look around'],
]

/** The lobby's keys, at the foot of its menu. Left out on touch screens, which have none. */
export default function ControlsHint() {
  return (
    <section className="hidden border-t border-white/15 pt-4 pointer-fine:block">
      <h3 className="font-sora text-lg font-bold">Keyboard and mouse</h3>
      <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-[15px]">
        {KEYS.map(([keys, what]) => (
          <div key={what} className="contents">
            <dt className="flex gap-1">
              {keys.map((k) => (
                <kbd key={k} className="grid h-7 min-w-7 place-items-center rounded-lg border border-white/30 bg-white/10 px-1.5 font-sora text-xs font-bold">
                  {k}
                </kbd>
              ))}
            </dt>
            <dd className="text-white/85">{what}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
