import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serveRanking } from './worker/local.ts'

export default defineConfig({
  plugins: [react(), {
    name: 'local-ranking',
    configureServer: serveRanking,
    configurePreviewServer: serveRanking,
  }],
  server: { fs: { deny: ['**/*.local*', '.env', '.env.*', '*.{crt,pem}', '**/.git/**'] } },
  build: {
    target: 'safari16',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\.core\.js$/ },
            { name: 'three-webgl', test: /three\.module\.js$/ },
          ],
        },
      },
    },
  },
})
