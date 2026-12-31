import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [] } },
  publicDir: false,
  server: { port: 8080, strictPort: true },
  build: { rolldownOptions: { input: 'demo.html' } },
})
