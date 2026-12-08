import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves this project site from /Pigskin-Wagering-Analytics/
  base: '/Pigskin-Wagering-Analytics/',
})
