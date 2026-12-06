import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
const nativeBuild = Number(gradle.match(/versionCode\s+(\d+)/)?.[1] ?? 1)

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __NATIVE_BUILD__: JSON.stringify(nativeBuild),
  },
  build: { chunkSizeWarningLimit: 2000 },
})
