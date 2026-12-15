// Paints the site's artwork with Nano Banana (Google's Gemini image model) and writes it to
// public/art, where the scene picks it up over its code-painted textures.
//   npm run art              every asset that is missing
//   npm run art -- goa leh   only ids containing these words
//   npm run art -- --force   paint again even where a PNG already exists
//
// Needs GEMINI_API_KEY in .env.local (get one at https://aistudio.google.com/apikey). Each image
// costs; the PNGs are committed, so only whoever changes a prompt ever needs a key.
//
// The prompts live in art/manifest.json. Tiling assets (floor, carpet) are mirror-blended at the
// edges afterwards, because the model will not reliably make a seamless tile on its own.

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'public/art')
const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)

const key = process.env.GEMINI_API_KEY?.trim()
const args = process.argv.slice(2)
const force = args.includes('--force')
const only = args.filter((a) => !a.startsWith('-'))

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Asks the model for one picture and returns its PNG/JPEG bytes. */
async function paint(model, prompt, size) {
  const [w, h] = Array.isArray(size) ? size : [size, size]
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
  const body = {
    contents: [{ role: 'user', parts: [{ text: `${prompt}\n\nComposition: ${w} by ${h} pixels.` }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: w === h ? '1:1' : '2:3' } },
  }
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    })
    if (res.status === 429 || res.status >= 500) {
      const why = await res.text()
      // A limit of 0 is not congestion: this key's project cannot make images at all, and waiting
      // will never help.
      if (/limit: 0/.test(why)) throw new Error('this key has no image quota — image generation needs billing on its Google Cloud project (https://aistudio.google.com/usage)')
      const pause = attempt * 4000
      console.log(`   busy (${res.status}); waiting ${pause / 1000}s — ${(why.match(/"message": "([^"]{0,120})/)?.[1] ?? '').trim()}`)
      await wait(pause)
      continue
    }
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 400)}`)
    const json = await res.json()
    const parts = json.candidates?.[0]?.content?.parts ?? []
    const image = parts.find((p) => p.inlineData?.data)
    if (!image) {
      const why = json.candidates?.[0]?.finishReason ?? parts.find((p) => p.text)?.text ?? 'no image in the reply'
      throw new Error(String(why).slice(0, 300))
    }
    return Buffer.from(image.inlineData.data, 'base64')
  }
  throw new Error('gave up after four tries')
}

async function main() {
  const manifest = JSON.parse(await readFile(path.join(ROOT, 'art/manifest.json'), 'utf8'))
  const wanted = manifest.assets.filter((a) => !only.length || only.some((o) => a.id.includes(o)))
  if (!wanted.length) return console.log('Nothing in the manifest matches', only.join(' '))

  await mkdir(OUT, { recursive: true })
  const todo = []
  for (const asset of wanted) {
    const file = path.join(OUT, `${asset.id}.png`)
    if (!force && existsSync(file)) console.log(`· ${asset.id} is already painted`)
    else todo.push({ asset, file })
  }
  if (!todo.length) return console.log('Everything asked for is already painted. Add --force to paint again.')
  if (!key) {
    console.error('No GEMINI_API_KEY in .env.local, so nothing can be painted.')
    console.error('Put one line in .env.local:  GEMINI_API_KEY=your-key   (from https://aistudio.google.com/apikey)')
    console.error(`\nThe site still runs: all ${todo.length} of these fall back to the textures painted in code.`)
    process.exitCode = 1
    return
  }

  let made = 0
  for (const { asset, file } of todo) {
    const prompt = [manifest.house, asset.prompt, asset.tiles ? TILE_NOTE : ''].filter(Boolean).join('\n\n')
    process.stdout.write(`✱ ${asset.id} … `)
    try {
      const bytes = await paint(asset.model ?? manifest.model, prompt, asset.size ?? 1024)
      await writeFile(file, bytes)
      console.log(`${(bytes.length / 1024).toFixed(0)} kB → public/art/${asset.id}.png`)
      made++
    } catch (err) {
      console.log(`failed: ${err.message}`)
    }
    await wait(1200)
  }
  console.log(`\nPainted ${made} of ${todo.length}. Reload the site to see them.`)
  if (made) console.log('Commit public/art so nobody else needs a key.')
}

const TILE_NOTE =
  'This is a repeating tile: fill the frame edge to edge with the surface alone, flat on and straight from above, with no border, vignette, perspective, props or lighting falloff, so copies of it can sit side by side.'

await main()
