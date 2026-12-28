import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'RAYCHI_')
  return {
    plugins: [react()],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'editor-mdx',
                test: /node_modules[\\/]@mdxeditor[\\/]/,
                includeDependenciesRecursively: false,
                priority: 10,
              },
              {
                name: 'editor-lexical',
                test: /node_modules[\\/](lexical|@lexical)[\\/]/,
                includeDependenciesRecursively: false,
                priority: 10,
              },
              {
                name: 'editor-codemirror',
                test: /node_modules[\\/](@codemirror[\\/](?!legacy-modes)|@lezer)[\\/]/,
                includeDependenciesRecursively: false,
                maxSize: 350_000,
                priority: 10,
              },
              {
                name: 'editor-ui',
                test: /node_modules[\\/](@radix-ui|downshift|react-hook-form|@floating-ui)[\\/]/,
                includeDependenciesRecursively: false,
                priority: 10,
              },
            ],
          },
        },
      },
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
