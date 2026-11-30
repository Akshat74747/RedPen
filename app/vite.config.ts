import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { evalDatasets } from './scripts/eval/devPlugin.ts'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Dev only: local evaluation datasets for /#/eval (never bundled).
    evalDatasets(
      {
        synthetic: here('../demo/synthetic-sheets'),
        dataset: here('../A Dataset of Digitized Student Examination Papers,'),
      },
      here('../demo/generated-scheme-with-teacher-key.json'),
    ),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
