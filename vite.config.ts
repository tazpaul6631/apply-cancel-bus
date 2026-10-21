import { existsSync, copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { API_BASE_URL } from './src/config/api-base.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

function copySqlWasm() {
  const src = resolve(root, 'node_modules/sql.js/dist/sql-wasm.wasm')
  const dest = resolve(root, 'public/sql-wasm.wasm')
  if (existsSync(src)) {
    mkdirSync(resolve(root, 'public'), { recursive: true })
    copyFileSync(src, dest)
  }
}

copySqlWasm()

const apiProxy = {
  '/sbr': {
    target: API_BASE_URL,
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), basicSsl()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    include: ['sql.js/dist/sql-wasm.js'],
    exclude: ['@capacitor-mlkit/barcode-scanning'],
  },
  server: {
    port: 5173,
    host: true,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    host: true,
    proxy: apiProxy,
  },
  build: {
    chunkSizeWarningLimit: 1600,
  },
})
