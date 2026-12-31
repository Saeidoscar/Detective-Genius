import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    {
      // The legacy UI dictionary is shared with V1. Only its literal keys used
      // by the V2 app ship on the phone. Keep every dynamic key family intact.
      name: 'v2-literal-locales',
      enforce: 'pre',
      apply: 'build',
      transform(raw, id) {
        if (!/\/i18n\/locales\/(fa|en)\.json$/.test(id)) return
        const src = join(process.cwd(), 'src')
        const app = readdirSync(src, {recursive:true, encoding:'utf8'})
          .filter(f=>/\.tsx?$/.test(f) && !f.startsWith('test/'))
          .map(f=>readFileSync(join(src,f),'utf8')).join('\n')
        const dict = JSON.parse(raw)
        for (const key of Object.keys(dict)) {
          if (/^(ui|ph|ans|btn|host|join_room|home|modal|lobby)_/.test(key) && !app.includes(key)) delete dict[key]
        }
        return JSON.stringify(dict)
      },
    },
  ],
  // Relative asset URLs so the Capacitor shell can serve the build from file://
  base: './',
  build: {
    rollupOptions:{output:{manualChunks(id){
      if(/\/campaign\/(questions|post)\.ts$/.test(id)) return "Casebook"
    }}},
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      // Shipped code only. The locale corpora are data, not logic; counting 1100
      // dictionary entries as "uncovered statements" would hide the number that
      // matters. `main.tsx` is the bootstrap and runs outside any test.
      include: ['src/**/*.{ts,tsx}'],
      // `src/engine/generated/**` is a build artifact — the canonical Kotlin engine
      // compiled to JavaScript. It is covered by behaviour instead: the
      // pass-the-phone suite plays a whole case through it. Measuring a 15k-line
      // machine translation as uncovered statements would say nothing about our
      // code and would hide the number that does.
      exclude: [
        'src/test/**',
        'src/i18n/locales/**',
        'src/main.tsx',
        'src/**/*.d.ts',
        'src/engine/generated/**',
      ],
      // A floor, not a target: register item TEST-5 asks for a number to regress
      // against. Raise these when coverage rises; never lower them to go green.
      // Measured 2026-12-17, after the dossier screens were driven end to end in
      // `test/dossier-ui` and `test/history-archive`: 94.2 / 85.1 / 83.3 / 94.2.
      // The floor sits a point or two below so ordinary refactors do not fail the
      // build, and a real regression does.
      thresholds: { statements: 90, branches: 84, functions: 78, lines: 90 },
    },
  },
})
