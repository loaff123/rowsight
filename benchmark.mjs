// Run with taskset -c 0 node benchmark.mjs on Linux. Use --stable to omit
// machine-dependent measurements on reruns. All lengths and margins are mm.
import assert from 'node:assert/strict'
import { solve } from './core.mjs'

const seed = 0x524f5753
let state = seed
function random(a, b) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return a + Math.floor((state / 4294967296) * (b - a + 1))
}

// Balanced 3 x 2 x 2 design, 20 replications. Build the incumbent first.
// Mixed sections admit at least one uniform alternative. In constrained
// sections the first two gaps have disjoint rise ranges by construction.
function generate(id, family, layout, barriers) {
  const grid = [5, 10, 20, 25, 50][id % 5]
  const n = random(5, 36),
    target = random(500, 1900)
  const start = grid * random(0, 300 / grid)
  const step = grid * random(100 / grid, Math.floor(250 / grid))
  const pitch = random(710, 1030),
    eyeLevel = random(1110, 1270),
    crown = random(80, 150)
  const rows = [],
    initial = [],
    rails = []
  let x = random(1700, 6000),
    h = start
  for (let i = 0; i < n; i++) {
    const regular = family === 'regular'
    const eye = regular ? eyeLevel : random(1050, 1310)
    const top = eye + (regular ? crown : random(85, 165))
    const offset = family === 'constrained' && i <= 2 ? 2 * i - 3 : random(-1, 1)
    const rise = regular ? step : step + grid * offset
    if (i) {
      h += rise
      x += regular ? pitch : random(650, 1140)
    }
    const ref = family === 'mixed' ? start + i * step : h
    const lo = Math.max(0, Math.min(h, ref) - random(65, 350))
    const hi = Math.max(h, ref) + random(65, 410)
    let lower = Math.max(0, Math.min(step, rise) - random(30, 95))
    let upper = Math.max(step, rise) + random(40, 145)
    if (family === 'constrained' && i === 1) upper = step - 1
    if (family === 'constrained' && i === 2) lower = step + 1
    rows.push([x, eye, top, lo, hi, i ? lower : 0, i ? upper : 0])
    initial.push(h)
  }
  if (barriers) {
    const count = random(1, 4)
    for (let k = 0; k < count; k++) {
      const i = random(Math.floor((k * n) / count), Math.floor(((k + 1) * n) / count) - 1)
      rails.push([rows[i][0] - random(100, 540), initial[i] + random(780, 1330)])
    }
  }
  return { id, family, p: { target, grid, layout, rows, rails }, initial }
}

function stress(id, layout, count, grid, tight) {
  const initial = [],
    rows = [],
    rails = []
  let h = 0
  for (let i = 0; i < 80; i++) {
    const rise = grid === 250 ? 250 : grid * random(20, 46)
    if (i) h += rise
    const eye = random(930, 1300)
    const lo = tight ? Math.max(0, h - 37) : 0
    const hi = tight ? h + 21 : i ? 20000 : 100
    rows.push([
      5200 + 1200 * i,
      eye,
      eye + random(80, 160),
      lo,
      hi,
      i && tight ? rise - 12 : 0,
      i ? (tight ? rise + 14 : 1500) : 0,
    ])
    initial.push(h)
    if (rails.length < count && i % 7 === 1) rails.push([rows[i][0] - 234, h + 1120])
  }
  return {
    id,
    family: 'stress',
    p: { target: grid === 250 ? 5000 : 900, grid, layout, rows, rails },
    initial,
  }
}

// Independent objective. The largest absolute numerator here is bounded by
// 2.4e9, so even comparisons after cross-multiplying by x <= 1e5 are exact.
function compare(a, b) {
  return a[0] * b[1] - b[0] * a[1]
}
function evaluate({ target, rows, rails, layout }, h) {
  let num = Infinity,
    den = 1,
    viewer = -1,
    blocker = -1
  const stride = layout === 'aligned' ? 1 : 2
  for (let j = 0; j < rows.length; j++) {
    const x = rows[j][0],
      eye = h[j] + rows[j][1]
    for (let i = j - stride; i >= 0; i -= stride) {
      const b = rows[i][0]
      const a = target * (x - b) + eye * b - x * (h[i] + rows[i][2])
      if (a * den < num * x) {
        num = a
        den = x
        viewer = j
        blocker = i
      }
    }
    for (const [b, z] of rails) {
      if (b >= x) continue
      const a = target * (x - b) + eye * b - x * z
      if (a * den < num * x) {
        num = a
        den = x
        viewer = j
        blocker = -1
      }
    }
  }
  return [num, den, viewer, blocker]
}
function check(p, h) {
  assert.equal(h.length, p.rows.length)
  for (let i = 0; i < h.length; i++) {
    const [, , , lo, hi, min, max] = p.rows[i],
      d = i ? h[i] - h[i - 1] : 0
    assert(Number.isSafeInteger(h[i]) && h[i] % p.grid === 0 && lo <= h[i] && h[i] <= hi)
    assert(min <= d && d <= max)
  }
  let [a, b] = evaluate(p, h)
  assert(Number.isSafeInteger(a))
  let g = Math.abs(a),
    r = b
  while (r) [g, r] = [r, g % r]
  return [a / g, b / g]
}

function unchanged(p, initial) {
  return { h: initial, score: evaluate(p, initial) }
}
function uniform(p) {
  const { grid, rows } = p
  let best = null
  const min = Math.max(...rows.slice(1).map((r) => r[5]))
  const max = Math.min(...rows.slice(1).map((r) => r[6]))
  for (let d = Math.ceil(min / grid) * grid; d <= max; d += grid) {
    const lo = Math.max(...rows.map((r, i) => r[3] - i * d))
    const hi = Math.min(...rows.map((r, i) => r[4] - i * d))
    for (let a = Math.ceil(lo / grid) * grid; a <= hi; a += grid) {
      const h = rows.map((_, i) => a + d * i)
      const score = evaluate(p, h)
      if (!best || compare(score, best.score) > 0) best = { h, score }
    }
  }
  return best
}
function greedy(p, initial) {
  const { grid, rows } = p,
    h = initial.slice()
  let score = evaluate(p, h),
    moves = 0
  for (;;) {
    let best = score,
      at = -1,
      value
    // To strictly improve the minimum, even this one limiting ray must
    // improve. Only raising its eye or lowering its row blocker can do so.
    for (const i of [score[2], score[3]]) {
      if (i < 0) continue
      const old = h[i],
        delta = i === score[2] ? grid : -grid
      for (let v = old + delta; rows[i][3] <= v && v <= rows[i][4]; v += delta) {
        if (i && (v - h[i - 1] < rows[i][5] || v - h[i - 1] > rows[i][6])) break
        const next = rows[i + 1]
        if (next && (h[i + 1] - v < next[5] || h[i + 1] - v > next[6])) break
        h[i] = v
        const candidate = evaluate(p, h)
        if (compare(candidate, best) > 0) {
          best = candidate
          at = i
          value = v
        }
      }
      h[i] = old
    }
    if (at < 0) return { h, score, moves }
    h[at] = value
    score = best
    moves++
  }
}

const cases = []
for (const family of ['regular', 'mixed', 'constrained']) {
  for (const layout of ['aligned', 'staggered']) {
    for (const barriers of [false, true]) {
      for (let rep = 0; rep < 20; rep++)
        cases.push(generate(cases.length, family, layout, barriers))
    }
  }
}
cases.push(
  stress(240, 'aligned', 0, 5, false),
  stress(241, 'staggered', 12, 5, false),
  stress(242, 'aligned', 12, 5, true),
  stress(243, 'aligned', 12, 250, false),
)

const methods = { unchanged, uniform, greedy, solve }
const samples = [],
  times = []
const cpuLimitUs = 5000000,
  rssLimitKiB = 384 * 1024
for (const { id, family, p, initial } of cases) {
  const margins = {},
    profiles = {},
    cpuUs = [],
    wallUs = []
  let moves
  for (const [key, run] of Object.entries(methods)) {
    const cpu = process.cpuUsage(),
      start = process.hrtime.bigint()
    const result = run(p, initial)
    const elapsed = Number(process.hrtime.bigint() - start) / 1000
    const used = process.cpuUsage(cpu)
    cpuUs.push(used.user + used.system)
    wallUs.push(Math.round(elapsed))
    assert(cpuUs.at(-1) <= cpuLimitUs, key + ' CPU limit, case ' + id)
    if (key === 'solve') {
      assert.deepEqual(check(p, result.low), result.margin)
      assert.deepEqual(check(p, result.high), result.margin)
      assert(result.low.every((v, i) => v <= result.high[i]))
      for (const score of Object.values(margins)) {
        if (score) assert(compare(result.margin, score) >= 0, 'objective regression, case ' + id)
      }
      margins.solve = result.margin
      profiles.low = result.low
      profiles.high = result.high
    } else {
      if (key === 'uniform' && family !== 'stress')
        assert.equal(result === null, family === 'constrained')
      if (!result) {
        assert.equal(key, 'uniform')
        margins[key] = null
        continue
      }
      profiles[key] = result.h
      margins[key] = check(p, result.h)
      assert.equal(compare(margins[key], result.score), 0)
      if (key === 'greedy') {
        moves = result.moves
        assert(compare(margins.greedy, margins.unchanged) >= 0)
      }
    }
  }
  const sample = {
    id,
    family,
    layout: p.layout,
    rows: p.rows.length,
    rails: p.rails.length,
    moves,
    margins,
  }
  if (id % 20 === Math.floor(id / 20) || family === 'stress') Object.assign(sample, { p, profiles })
  samples.push(sample)
  times.push({ id, cpuUs, wallUs })
}

const paired = samples.filter((s) => s.family !== 'stress')
const mm = ([a, b]) => a / b
const summary = {
  cases: paired.length,
  nonnegative: paired.filter((s) => s.margins.solve[0] >= 0).length,
}
for (const key of ['unchanged', 'uniform', 'greedy']) {
  const pairs = paired.map((s) => s.margins).filter((m) => m[key])
  const wins = pairs.filter((m) => compare(m.solve, m[key]) > 0).length
  const gains = pairs.map((m) => mm(m.solve) - mm(m[key])).sort((a, b) => a - b)
  const median = (gains[(gains.length - 1) >> 1] + gains[gains.length >> 1]) / 2
  summary[key] = {
    eligible: pairs.length,
    wins,
    ties: pairs.length - wins,
    nonnegative: pairs.filter((m) => m[key][0] >= 0).length,
    medianGainMm: +median.toFixed(3),
    maxGainMm: +gains.at(-1).toFixed(3),
  }
}
const timing = Object.keys(methods).map((method, i) => {
  const cpu = times.map((t) => t.cpuUs[i]).sort((a, b) => a - b)
  return {
    method,
    totalCpuUs: cpu.reduce((a, b) => a + b),
    p95CpuUs: cpu[Math.ceil(0.95 * cpu.length) - 1],
    maxCpuUs: cpu.at(-1),
    maxWallUs: Math.max(...times.map((t) => t.wallUs[i])),
  }
})
const report = { seed, summary, samples }
const maxRSSKiB = process.resourceUsage().maxRSS
assert(maxRSSKiB < rssLimitKiB)
if (!process.argv.includes('--stable'))
  report.measurements = {
    node: process.version,
    cpuLimitUs,
    rssLimitKiB,
    maxRSSKiB,
    methodOrder: Object.keys(methods),
    timing,
    times,
  }
console.log(JSON.stringify(report))
