import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const frontendSrcDir = path.join(rootDir, 'frontend', 'src')

async function loadEsbuild() {
  try {
    return await import('esbuild')
  } catch (rootErr) {
    const req = createRequire(import.meta.url)
    for (const candidate of [
      path.join(rootDir, 'node_modules', 'esbuild'),
      path.join(rootDir, 'frontend', 'node_modules', 'esbuild'),
    ]) {
      try {
        return req(candidate)
      } catch {}
    }
    throw rootErr
  }
}

function makeAliasPlugin() {
  const exts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']
  return {
    name: 'frontend-at-alias',
    setup(buildCtx) {
      buildCtx.onResolve({ filter: /^@\// }, (args) => {
        const base = path.join(frontendSrcDir, args.path.slice(2))
        for (const candidate of [base, ...exts.map((ext) => base + ext)]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return { path: candidate }
          }
        }
        return { path: base }
      })
    },
  }
}

async function run() {
  console.log(`[build-card-rules] node=${process.version} platform=${process.platform} arch=${process.arch}`)
  fs.mkdirSync(path.join(rootDir, 'pb', 'pb_hooks'), { recursive: true })
  fs.mkdirSync(path.join(rootDir, 'scripts', 'generated'), { recursive: true })

  const esbuild = await loadEsbuild()
  console.log(`[build-card-rules] esbuild=${esbuild.version || 'loaded'}`)

  const jobs = [
    {
      name: 'uno-flex-rules',
      entryPoints: [path.join(rootDir, 'frontend/src/games/uno-flex/rules.ts')],
      outfile: path.join(rootDir, 'pb/pb_hooks/uno-flex-rules.cjs'),
      bundle: true,
      format: 'cjs',
      platform: 'neutral',
      target: 'es2019',
    },
    {
      name: 'kinnistu-deal-rules',
      entryPoints: [path.join(rootDir, 'frontend/src/games/kinnistu-deal/logic.ts')],
      outfile: path.join(rootDir, 'pb/pb_hooks/kinnistu-deal-rules.cjs'),
      bundle: true,
      format: 'cjs',
      platform: 'neutral',
      target: 'es2019',
    },
    {
      name: 'official-packs',
      entryPoints: [path.join(rootDir, 'frontend/src/data/official-packs.ts')],
      outfile: path.join(rootDir, 'scripts/generated/official-packs.cjs'),
      bundle: true,
      format: 'cjs',
      platform: 'node',
      target: 'es2022',
      plugins: [makeAliasPlugin()],
    },
  ]

  for (const { name, ...opts } of jobs) {
    console.log(`[build-card-rules] building ${name}...`)
    await esbuild.build(opts)
    console.log(`[build-card-rules] built ${name}`)
  }
}

run().catch((err) => {
  console.error('[build-card-rules] FAILED:', err?.stack || err)
  process.exit(1)
})
