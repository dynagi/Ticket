import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const MOVIES = resolve(import.meta.dirname, '../public/assets/movies')
const ID = '\0virtual:movie-files'

const list = (folder) => {
  try {
    return readdirSync(resolve(MOVIES, folder))
      .filter((f) => /\.(mp4|webm|jpe?g|png|webp|avif)$/i.test(f))
      .map((f) => `/assets/movies/${folder}/${f}`)
  } catch {
    return []
  }
}

/**
 * Tells the app which preview videos and posters are really in public/assets/movies, so it never
 * asks for one that isn't there. Adding or removing a file refreshes the page while developing.
 */
export function movieFiles() {
  return {
    name: 'aura-movie-files',
    resolveId: (source) => (source === 'virtual:movie-files' ? ID : undefined),
    load: (source) => (source === ID ? `export default ${JSON.stringify([...list('previews'), ...list('posters')])}` : undefined),
    configureServer(server) {
      server.watcher.add(MOVIES)
      const changed = (file) => {
        if (!resolve(file).startsWith(MOVIES)) return
        const module = server.moduleGraph.getModuleById(ID)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', changed)
      server.watcher.on('unlink', changed)
    },
  }
}
