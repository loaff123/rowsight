import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { solve, audit, structuralIssue, minimumTarget, parse, csv } from './core.mjs'
import { sample, balcony, studio } from './presets.mjs'

const aligned = { ...sample, layout: 'aligned' }
const { deepEqual: eq, throws } = assert
test('editor preset matches the CLI source and saved exact endpoints', () => {
  eq(sample, parse(readFileSync('example.json', 'utf8')))
  const result = solve(sample)
  eq(result, parse(readFileSync('evidence/demo.json', 'utf8')))
  eq(result.margin, [5, 2])
  const w = audit(sample, result.low).worst
  eq([w.viewer, w.index, w.n, w.d], [2, 0, 15000, 6000])
  eq(
    audit(
      sample,
      sample.rows.map((_, i) => 200 * i),
    ).margin,
    [-50, 1],
  )
})
test('a valid mix of optimal endpoints can lose clearance', () => {
  const { low, high } = solve(sample)
  eq(audit(sample, low.with(1, high[1])).margin, [-750, 23])
  throws(() => audit(sample, low.with(6, high[6])), /rise/)
  throws(() => audit(sample, low.with(1, 101)), /level/)
})
test('negative optimum and a structural conflict have different results', () => {
  eq(solve(aligned).margin, [-75, 1])
  eq(structuralIssue(aligned), null)
  const p = structuredClone(sample)
  p.rows[1].splice(5, 2, 101, 124)
  eq(structuralIssue(p), { row: 1, reason: 'rise', lo: 125, hi: 100 })
  eq(solve(p), { error: 'infeasible' })
  eq(minimumTarget(p), null)
  p.rows[1].splice(5, 2, 101, 126)
  p.rows[2][4] = 220
  eq(structuralIssue(p), { row: 2, reason: 'level', lo: 225, hi: 200 })
  eq(solve(p), { error: 'infeasible' })
})
test('inverse boundaries include equality and reject the preceding mm', () => {
  for (const [p, g, limit] of [
    [sample, 0, 892],
    [sample, 25, 984],
    [aligned, 0, 1534],
    [aligned, 25, 1717],
    [balcony, 0, 1100],
  ]) {
    eq(minimumTarget(p, g), limit)
    for (const delta of [-1, 0]) {
      const [num, den] = solve({ ...p, target: limit + delta }).margin
      eq(num >= den * g, delta === 0)
    }
  }
  throws(() => minimumTarget(sample, 0.25), /desired/)
})
test('rail can govern even at the front', () => {
  const s = solve(balcony)
  eq(s.margin, [0, 1])
  const { worst } = audit(balcony, s.low)
  eq([worst.type, worst.viewer, worst.index], ['rail', 0, 0])
  const p = { ...sample, rails: [[1, 24000]] }
  eq(minimumTarget(p), null)
  assert(solve(p).margin[0] < 0)
})
test('unobstructed viewers do not set the minimum', () => {
  const s = solve(studio)
  eq(s.margin, [2810, 37])
  eq(audit(studio, s.high).rays.slice(0, 2), [null, null])
  eq(csv(studio, s.low).split('\n')[1].split(',').slice(7), Array(5).fill(''))
})
test('nearly tangent rays keep their sign at the maximum distance', () => {
  for (const v of [-1, 0, 1]) {
    const rows = [1, 2, 100000].map((x, i) => [
      x,
      1200 + (i === 2 ? v : 0),
      i === 2 ? 1300 : 1200,
      0,
      0,
      0,
      0,
    ])
    eq(solve({ ...sample, target: 1200, rows, rails: [] }).margin, [v, v ? 100000 : 1])
  }
})
test('exact zero and fixed rises at 80 almost coincident rows', () => {
  const p = {
    grid: 5,
    layout: 'aligned',
    target: 1200,
    rows: Array.from({ length: 80 }, (_, i) => [99921 + i, 1200, 1200, 0, 20000, 0, 0]),
    rails: [],
  }
  const start = performance.now()
  eq(solve(p), { low: Array(80).fill(0), high: Array(80).fill(0), margin: [0, 1] })
  assert(performance.now() - start < 5000)
})
test('zero focus can work at maximum eye level and grid', () => {
  const p = {
    ...sample,
    grid: 250,
    rails: [],
    target: 0,
    rows: [
      [1, 500, 500, 18500, 18500, 0, 0],
      [2, 500, 500, 18500, 18500, 0, 0],
      [3, 2200, 2500, 20000, 20000, 1500, 1500],
    ],
  }
  eq(solve(p).margin, [-11600, 1])
  p.rows[0][0] = 99998
  p.rows[1][0] = 99999
  p.rows[2][0] = 100000
  eq(minimumTarget(p, 1000), 0)
})
test('malformed, repeated and colliding input', () => {
  for (const s of ['{"a":1,"a":2}', '{"a":1,"\\u0061":3}', '1e2', '0.01']) throws(() => parse(s))
  eq(parse('{"a":"e:."}'), { a: 'e:.' })
  for (const diff of [
    { target: NaN },
    { layout: 'unknown' },
    { other: true },
    { rails: [[4200, 0]] },
    {
      rails: [
        [1, 2],
        [1, 3],
      ],
    },
    { rows: sample.rows.toReversed() },
  ])
    throws(() => solve({ ...sample, ...diff }))
})
test('stdin and CLI export only validated results', () => {
  const cli = (input, ...args) =>
    spawnSync(process.execPath, ['cli.mjs', '-', ...args], { input, encoding: 'utf8' })
  const high = cli(JSON.stringify(sample), '--high')
  eq(high.status, 0)
  eq(high.stdout, csv(sample, solve(sample).high))
  assert(high.stdout.includes('row-1,4200,1300,5,2'))
  const bad = cli('{', '--csv')
  eq(bad.status, 1)
  eq(bad.stdout, '')
})
