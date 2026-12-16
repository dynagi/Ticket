import { useEffect, useRef } from 'react'
import { useRuntime } from '../context'

interface Drop {
  x: number
  y: number
  r: number
  life: number
  vy: number
}

/**
 * 4DX: water drops over your view after a water spray from the seat in front. Draws only while
 * drops are left, on its own small loop.
 */
export default function WaterOverlay() {
  const { director } = useRuntime()
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    let drops: Drop[] = []
    let raf = 0
    let last = 0
    const size = () => {
      c.width = window.innerWidth
      c.height = window.innerHeight
    }
    size()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      g.clearRect(0, 0, c.width, c.height)
      drops = drops.filter((d) => (d.life -= dt) > 0)
      for (const d of drops) {
        d.y += d.vy * dt
        const a = Math.min(1, d.life) * 0.8
        const gr = g.createRadialGradient(d.x - d.r * 0.35, d.y - d.r * 0.35, 0, d.x, d.y, d.r)
        gr.addColorStop(0, `rgba(255,255,255,${a * 0.7})`)
        gr.addColorStop(0.25, `rgba(220,230,255,${a * 0.12})`)
        gr.addColorStop(1, `rgba(200,215,255,${a * 0.05})`)
        g.fillStyle = gr
        g.beginPath()
        g.arc(d.x, d.y, d.r, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = `rgba(235,240,255,${a * 0.35})`
        g.lineWidth = 1
        g.stroke()
      }
      raf = drops.length ? requestAnimationFrame(frame) : 0
    }
    director.onSpray = () => {
      const w = c.width
      const h = c.height
      for (let i = 0; i < 55; i++) drops.push({ x: Math.random() * w, y: Math.random() * h * 0.85, r: 3 + Math.random() * 10, life: 2.5 + Math.random() * 2, vy: Math.random() * 14 })
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    window.addEventListener('resize', size)
    return () => {
      director.onSpray = null
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', size)
    }
  }, [director])

  return <canvas ref={canvas} className="t3-water" aria-hidden="true" />
}
