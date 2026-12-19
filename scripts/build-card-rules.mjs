import { build } from 'esbuild'
import path from 'node:path'

await build({
  entryPoints: ['frontend/src/games/uno-flex/rules.ts'],
  outfile: 'pb/pb_hooks/uno-flex-rules.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  target: 'es2019',
})

await build({
  entryPoints: ['frontend/src/games/kinnistu-deal/logic.ts'],
  outfile: 'pb/pb_hooks/kinnistu-deal-rules.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  target: 'es2019',
})

await build({
  entryPoints: ['frontend/src/data/official-packs.ts'],
  outfile: 'scripts/generated/official-packs.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
  alias: { '@': path.resolve('frontend/src') },
})
