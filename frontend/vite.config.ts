import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.FRONTEND_PORT) || 5174,
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.BACKEND_PORT || 8001}`,
        changeOrigin: true,
      },
      '/ws': {
        target: `ws://localhost:${process.env.BACKEND_PORT || 8001}`,
        ws: true,
      }
    }
  }
})
