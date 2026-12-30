import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The production build lives under /ctkpart/ (http://SERVER/ctkpart); local dev stays at /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ctkpart/' : '/',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
}))