import { build } from 'esbuild'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

async function bundleContent() {
  const entry = resolve(__dirname, '../src/content/index.ts')
  const outfile = resolve(__dirname, '../dist/content.js')

  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: 'iife',
    target: ['chrome120'],
    platform: 'browser',
    define: {
      'import.meta.env.PROD': 'true',
      'import.meta.env.DEV': 'false',
    },
    banner: {
      js: '// Bundled via esbuild for Chrome content script\n',
    },
    minify: true,
    sourcemap: false,
  })

  console.log('Content script bundled ->', outfile)
}

bundleContent().catch((error) => {
  console.error('Failed to bundle content script', error)
  process.exit(1)
})
