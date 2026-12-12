import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // three.js + drei make the lazy 3D chunk large; it loads behind the loading screen.
    chunkSizeWarningLimit: 1600,
  },
})
