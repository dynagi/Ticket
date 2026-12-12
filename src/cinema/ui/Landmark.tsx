import type { Landmark as Kind } from '../../data/cinema/types'

// Simplified outlines of a building each city is known for. Drawn on a 120 x 80 plate, ground at y = 80.
const SHAPES: Record<Kind, string> = {
  gateway: 'M22 80V34h8v-6h6v6h10v-8h28v8h10v-6h6v6h8v46H74V58a14 14 0 0 0-28 0v22zM46 26q0-10 14-12 14 2 14 12zM59 8h2v8h-2z',
  indiagate: 'M30 80V26h60v54H74V50a14 14 0 0 0-28 0v30zM26 20h68v7H26zM34 13h52v7H34zM44 7h32v6H44z',
  vidhana: 'M8 80V48h104v32zM14 42h92v6H14zM44 80V36h32v44zM40 32h40v5H40zM48 32q0-18 12-20 12 2 12 20zM59 4h2v10h-2zM16 42q0-9 7-10 7 1 7 10zM90 42q0-9 7-10 7 1 7 10z',
  charminar: 'M24 80V12h9v68zM87 80V12h9v68zM22 12q0-8 6.500-11 6.500 3 6.500 11zM85 12q0-8 6.500-11 6.500 3 6.500 11zM33 80V36h54v44H75V62a15 15 0 0 0-30 0v18zM33 28h54v9H33zM20 34h17v4H20zM83 34h17v4H83zM44 28q3-8 16-8t16 8z',
  gopuram: 'M30 80l4-14h52l4 14zM36 65l3-12h42l3 12zM41 52l3-11h32l3 11zM46 40l3-10h22l3 10zM50 29l2-8h16l2 8zM50 21q0-9 10-9t10 9zM55 12V6h2v6zM59 12V4h2v8zM63 12V6h2v6z',
  bridge: 'M0 62h120v6H0zM26 80V18h7v62zM87 80V18h7v62zM24 14h11v5H24zM85 14h11v5H85zM29 18L0 60v-6L28 12zM91 18l29 42v-6L92 12zM30 18q30 46 60 0v8q-30 44-60 0zM42 62V40h2v22zM52 62V46h2v16zM66 62V46h2v16zM76 62V40h2v22z',
  wada: 'M10 80V44h20v36zM90 80V44h20v36zM8 38h6v7H8zM18 38h5v7h-5zM26 38h6v7h-6zM88 38h6v7h-6zM98 38h5v7h-5zM106 38h6v7h-6zM30 80V34h60v46H70V60a10 10 0 0 0-20 0v20zM32 34V22h56v12h-4v-7h-7v7h-5v-7h-8v7h-8v-7h-8v7h-5v-7h-7v7zM28 18h64v5H28z',
  minarets: 'M22 80V22h12v58zM86 80V22h12v58zM19 34h18v4H19zM83 34h18v4H83zM19 50h18v4H19zM83 50h18v4H83zM22 22l6-16 6 16zM86 22l6-16 6 16zM34 80V50h52v30H72V66a12 12 0 0 0-24 0v14zM44 50q0-16 16-18 16 2 16 18z',
  hawamahal: 'M14 80V46h92v34zM24 46V34h72v12zM36 34V22h48v12zM48 22V12h24v10zM54 12q0-7 6-9 6 2 6 9zM38 22q0-5 5-7 5 2 5 7zM72 22q0-5 5-7 5 2 5 7zM25 34q0-5 5-7 5 2 5 7zM85 34q0-5 5-7 5 2 5 7zM15 46q0-5 5-7 5 2 5 7zM95 46q0-5 5-7 5 2 5 7z',
  nets: 'M0 74h120v6H0zM20 74L48 12l3 2-26 60zM48 12l52 18-1 3-52-17zM100 31L70 64 36 50 48 14l3 1-11 33 29 12 28-31zM70 74q0-8 14-8h26l-8 8zM88 66V48h2v18zM91 49q12 2 14 14H91z',
  skyline: 'M14 80V38h16v42zM34 80V22h14v58zM52 80V32h18v48zM74 80V14h12v66zM90 80V42h16v38z',
}

const WINDOWS: Partial<Record<Kind, string>> = {
  hawamahal: 'M20 66v-8a4 4 0 0 1 8 0v8zM34 66v-8a4 4 0 0 1 8 0v8zM48 66v-8a4 4 0 0 1 8 0v8zM64 66v-8a4 4 0 0 1 8 0v8zM78 66v-8a4 4 0 0 1 8 0v8zM92 66v-8a4 4 0 0 1 8 0v8z',
  vidhana: 'M16 80V56h3v24zM24 80V56h3v24zM32 80V56h3v24zM85 80V56h3v24zM93 80V56h3v24zM101 80V56h3v24zM55 80V56h10v24z',
}

/** A city's landmark in front of a row of rooftops. Decorative. */
export default function Landmark({ kind, active = false, className = '' }: { kind: Kind; active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className={className}>
      <circle cx="92" cy="22" r="11" fill="var(--color-sun)" />
      <path d="M0 80V58h9V48h8v12h8V42h9v20h9V50h8v12h10V40h9v20h8V52h9v10h8V46h9v14h8V54h8v26z" fill="#cfc0ff" />
      <path d={SHAPES[kind]} fill={active ? 'var(--color-grape-dark)' : 'var(--color-grape)'} fillRule="evenodd" />
      {WINDOWS[kind] && <path d={WINDOWS[kind]} fill="#cfc0ff" />}
    </svg>
  )
}
