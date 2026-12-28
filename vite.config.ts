import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'RAYCHI_')
  return {
    plugins: [react()],
    build: {
      // The editor is lazy-loaded only when editing; its MDXEditor/Lexical/CodeMirror chunk is
      // intentionally deferred, so allow it while keeping the initial bundle below the threshold.
      chunkSizeWarningLimit: 800,
    },
    server: {
      proxy: {
        '/api': {
          target: env.RAYCHI_API_URL ?? 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
  }
})
