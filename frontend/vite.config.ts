import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

declare const process: { env: Record<string, string | undefined> };

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/') ||
            id.includes('/react-router-dom/') ||
            id.includes('/react-router/') ||
            id.includes('/@remix-run/router/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/lightweight-charts/')) return 'vendor-tv-charts';
          if (id.includes('/chart.js/') || id.includes('/react-chartjs-2/')) return 'vendor-charts';
          if (id.includes('/d3/') || id.includes('/d3-')) return 'vendor-d3';
          if (id.includes('/gsap/') || id.includes('/@gsap/')) return 'vendor-gsap';
          if (id.includes('/animejs/')) return 'vendor-anime';
          if (id.includes('/lucide-react/')) return 'vendor-icons';
          if (id.includes('/@capacitor/')) return 'vendor-capacitor';
          return undefined;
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
