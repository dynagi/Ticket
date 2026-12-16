import './theatre.css'

/** The loading screen while the theatre's code itself downloads. Kept apart so it loads at once. */
export default function LoaderShell({ name }: { name: string }) {
  return (
    <div className="t3">
      <div className="t3-load" role="status">
        <div>
          <b>Opening {name}…</b>
          <div className="t3-bar">
            <i style={{ width: '15%' }} />
          </div>
          <small>Loading the 3D engine</small>
        </div>
      </div>
    </div>
  )
}
