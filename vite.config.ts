import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // GitHub Pages project site: https://ryzenrover.github.io/Rover-Post/
  // Keep `/` in development so local `npm run dev` stays at http://127.0.0.1:5173.
  base: mode === 'production' ? '/Rover-Post/' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
}))
