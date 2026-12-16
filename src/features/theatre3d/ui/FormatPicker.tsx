import { FORMAT_KEYS, FORMATS, type FormatKey } from '../config/formats'
import { useRuntime } from '../context'

/** The five halls as buttons, for the intro. */
export function FormatPicker() {
  const { director, switchFormat, showFormat } = useRuntime()
  const now = director.cfg.key
  return (
    <div className="t3-fmts" role="group" aria-label="Screen format">
      {FORMAT_KEYS.map((k) => (
        <button key={k} type="button" className="t3-fp" aria-pressed={k === now} onClick={() => k !== now && switchFormat(k, false)}>
          {FORMATS[k].label}
          {k === showFormat && <small> your show</small>}
        </button>
      ))}
    </div>
  )
}

/** The same choice as a menu, in the title bar over the seat map. */
export function FormatSelect() {
  const { director, switchFormat } = useRuntime()
  return (
    <select className="t3-fsel" aria-label="Screen format" value={director.cfg.key} onChange={(e) => switchFormat(e.target.value as FormatKey, true)}>
      {FORMAT_KEYS.map((k) => (
        <option key={k} value={k}>
          {FORMATS[k].label}
        </option>
      ))}
    </select>
  )
}
