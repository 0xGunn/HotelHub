import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Several dependencies reach for React through different specifiers.
    // Without this the bundler instantiates two copies and every hook call
    // fails, because only one of them receives react-dom's dispatcher.
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react-router', 'react-router-dom'],
  },
  // The app calls `/api/v1/...` relatively, so both the dev server and the
  // preview server proxy that prefix to the FastAPI backend. Nothing has to
  // know an absolute URL, and there is no CORS round trip in development.
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
})
