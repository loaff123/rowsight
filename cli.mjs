import { readFileSync } from 'node:fs'
import { parse, solve, minimumTarget, csv } from './core.mjs'
try {
  const [cmd, ...args] = process.argv.slice(2)
  const batch = cmd === 'batch' || cmd === 'inverse-batch'
  if (
    !cmd ||
    (args.length && (batch || args.length !== 1 || !['--csv', '--high'].includes(args[0])))
  )
    throw Error('usage')
  const p = parse(
    readFileSync(
      cmd === 'demo' ? new URL('./example.json', import.meta.url) : batch || cmd === '-' ? 0 : cmd,
      'utf8',
    ),
  )
  if (batch)
    console.log(
      JSON.stringify(cmd === 'batch' ? p.map(solve) : p.map(([v, d]) => minimumTarget(v, d))),
    )
  else {
    const result = solve(p)
    if (result.error) throw Error('infeasible')
    if (args.length) process.stdout.write(csv(p, result[args[0] === '--high' ? 'high' : 'low']))
    else console.log(JSON.stringify(result, null, 2))
  }
} catch (e) {
  console.error(
    'RowSight · ' +
      (e instanceof SyntaxError ? 'JSON' : e.code || e.message) +
      ' · node cli.mjs demo|FILE|- [--csv|--high] or batch|inverse-batch',
  )
  process.exitCode = 1
}
