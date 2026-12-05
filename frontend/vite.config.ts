import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

declare const process: { env: Record<string, string | undefined> };

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['lightweight-charts', 'chart.js', 'react-chartjs-2'],
          'vendor-d3': ['d3'],
          'vendor-motion': ['gsap', '@gsap/react', 'animejs'],
          'vendor-icons': ['lucide-react'],
          'vendor-capacitor': ['@capacitor/core'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.FRONTEND_PORT) || 5174,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.BACKEND_PORT || 8001}`,
        changeOrigin: true,
      },
      '/ws': {
        target: `ws://127.0.0.1:${process.env.BACKEND_PORT || 8001}`,
        ws: true,
      }
    }
  }
})
