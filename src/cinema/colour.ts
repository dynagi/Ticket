/** A film's own colour, from its poster: the average of its livelier pixels at full strength, as red, green and blue from 0 to 1. */
export function colourOf(url: string, done: (c: [number, number, number] | null) => void) {
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = 12
    c.height = 18
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return done(null)
    g.drawImage(img, 0, 0, 12, 18)
    const px = g.getImageData(0, 0, 12, 18).data
    const sum = [0, 0, 0]
    for (let i = 0; i < px.length; i += 4) {
      const spread = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])
      for (const j of [0, 1, 2]) sum[j] += px[i + j] * spread
    }
    const most = Math.max(...sum)
    done(most > 0 ? [sum[0] / most, sum[1] / most, sum[2] / most] : null)
  }
  img.onerror = () => done(null)
  img.src = url
}
