const ok = (v, msg) => {
  if (!v) throw new Error(msg)
}
const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b
const list = (a, n, m = n) => Array.isArray(a) && int(a.length, n, m)
const gcd = (x, y) => (y ? gcd(y, x % y) : x)
function fraction(a, b) {
  const g = gcd(Math.abs(a), b)
  return [a / g || 0, b / g]
}
export function parse(text) {
  let n = 0
  const obj = JSON.parse(text, (_, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) n += Object.keys(v).length
    return v
  })
  const bare = text.replace(/"(?:[^"\\]|\\.)*"/g, '""')
  ok((bare.match(/:/g) || []).length === n && !/[.eE]/.test(bare), 'integer')
  return obj
}
export function validate(p) {
  ok(p && Object.keys(p).sort().join(',') === 'grid,layout,rails,rows,target', 'fields')
  ok(int(p.target, 0, 5000) && int(p.grid, 5, 250), 'dimensions')
  ok(['aligned', 'staggered'].includes(p.layout), 'layout')
  ok(list(p.rows, 3, 80) && list(p.rails, 0, 12), 'size')
  const taken = new Set()
  let prev = 0
  for (const r of p.rows) {
    ok(list(r, 7), 'row')
    const [x, e, t, l, u, a, b] = r
    ok(
      int(x, prev + 1, 100000) &&
        int(e, 500, 2200) &&
        int(t, e, 2500) &&
        int(l, 0, 20000) &&
        int(u, l, 20000) &&
        int(a, 0, prev ? 1500 : 0) &&
        int(b, a, prev ? 1500 : 0),
      'row',
    )
    taken.add(x)
    prev = x
  }
  for (const r of p.rails) {
    ok(list(r, 2) && int(r[0], 1, prev - 1) && !taken.has(r[0]) && int(r[1], 0, 24000), 'rail')
    taken.add(r[0])
  }
}
function blocks(p, i, j) {
  return p.layout === 'aligned' || (j - i) % 2 === 0
}
export function audit(p, h) {
  validate(p)
  const { rows, rails, target: f, grid: g } = p
  ok(list(h, rows.length), 'length')
  let worst = null
  const rays = rows.map(([x, e, , l, u, a, b], j) => {
    ok(int(h[j], l, u) && !(h[j] % g), 'level')
    if (j) ok(int(h[j] - h[j - 1], a, b), 'rise')
    let result = null
    function visit(distance, z, type, index) {
      const n = (f - z) * x + (h[j] + e - f) * distance
      if (!result || n < result.n) result = { n, d: x, type, index, distance, z, viewer: j }
    }
    for (let i = 0; i < j; i++) if (blocks(p, i, j)) visit(rows[i][0], h[i] + rows[i][2], 'row', i)
    rails.forEach(([v, z], i) => {
      if (v < x) visit(v, z, 'rail', i)
    })
    if (result && (!worst || result.n * worst.d < worst.n * x)) worst = result
    return result
  })
  return { margin: fraction(worst.n, worst.d), worst, rays }
}
// Form directed lower bounds A*h[to] >= B*h[from] + K.
// Reverse and invert them for the simultaneous greatest profile.
function model(p) {
  validate(p)
  const { rows, grid: g, target: f } = p
  const floor = rows.map((r) => Math.ceil(r[3] / g) * g)
  const ceiling = rows.map((r) => Math.floor(r[4] / g) * g)
  const outgoing = rows.map(() => []),
    incoming = rows.map(() => [])
  // Prefix upper bound on any achievable rise, snapped per step.
  const rise = [0]
  for (let i = 1; i < rows.length; i++) rise.push(rise[i - 1] + Math.floor(rows[i][6] / g) * g)
  const constants = []
  function edge(i, j, a, b, k, viewer = -1) {
    const arc = { i, j, a, b, k, viewer }
    outgoing[i].push(arc)
    incoming[j].push(arc)
  }
  for (let j = 0; j < rows.length; j++) {
    const [x, e, , , , min, max] = rows[j]
    if (j) {
      edge(j - 1, j, 1, 1, min)
      edge(j, j - 1, 1, 1, -max)
    }
    for (let i = 0; i < j; i++)
      if (blocks(p, i, j)) {
        const [b, , top] = rows[i]
        edge(i, j, b, x, (top - f) * x + (f - e) * b, j)
      }
    for (const [b, z] of p.rails) if (b < x) constants.push({ j, b, k: (z - f) * x + (f - e) * b })
  }
  return function close(num, den, upper = false) {
    // Round the requested margin up to one integer numerator per viewer.
    const q = rows.map((r) => Math.ceil((num * r[0]) / den))
    const h = (upper ? ceiling : floor).slice()
    for (const { j, b, k } of constants) {
      const need = Math.ceil((k + q[j]) / (b * g)) * g
      if (upper && need > h[j]) return null
      if (!upper && need > h[j]) h[j] = need
    }
    const pending = rows.map(() => true),
      n = rows.length
    for (let j = 0; j < n; j++) if (h[j] > ceiling[j] || h[j] < floor[j]) return null
    let remaining = n,
      i = upper ? n - 1 : 0
    while (remaining) {
      if (pending[i]) {
        pending[i] = false
        remaining--
        for (const r of upper ? incoming[i] : outgoing[i]) {
          const j = upper ? r.i : r.j,
            k = r.k + (r.viewer < 0 ? 0 : q[r.viewer])
          let v = upper
            ? Math.floor((h[i] * r.a - k) / (r.b * g)) * g
            : Math.ceil((h[i] * r.b + k) / (r.a * g)) * g
          // A row sightline has slope x[j]/x[i] > 1 in platform heights.
          // Raising i by a grid step cannot lower the rise required above i.
          if (!upper && r.viewer >= 0 && v - h[i] > rise[j] - rise[i]) return null
          // Reverse sweep: substitute h[i] <= h[j] + total allowed rise
          // into a*h[i] >= b*h[j]+k to cap the blocking platform directly.
          if (upper && r.viewer >= 0) {
            const limit = (rise[i] - rise[j]) * r.a - k
            v = Math.min(v, Math.floor(limit / ((r.b - r.a) * g)) * g)
          }
          if (upper ? v < h[j] : v > h[j]) {
            if (v > ceiling[j] || v < floor[j]) return null
            h[j] = v || 0
            if (!pending[j]) {
              pending[j] = true
              remaining++
            }
          }
        }
      }
      i = upper ? (i + n - 1) % n : (i + 1) % n
    }
    if (upper) for (const { j, b, k } of constants) if (h[j] * b < k + q[j]) return null
    return h
  }
}
export function solve(p) {
  const close = model(p),
    m = p.rows.at(-1)[0]
  // Every ray height lies in [0,22200], every blocker top in [0,24000].
  let l = -24000 * m,
    u = 22201 * m
  if (!close(l, m)) return { error: 'infeasible' }
  while (u - l > 1) {
    const mid = Math.floor((l + u) / 2)
    if (close(mid, m)) l = mid
    else u = mid
  }
  // Bracket width 1/m. Each viewer contributes at most one fraction.
  const candidates = []
  for (const [x] of p.rows) {
    const n = Math.ceil((l * x) / m)
    if (n * m < u * x) candidates.push([n, x])
  }
  candidates.sort(([a, b], [c, d]) => a * d - b * c)
  let left = 0,
    right = candidates.length
  while (right - left > 1) {
    const mid = (left + right) >> 1
    if (close(...candidates[mid])) left = mid
    else right = mid
  }
  const margin = fraction(...candidates[left]),
    low = close(...margin),
    high = close(...margin, true)
  for (const h of [low, high]) {
    const [n, d] = audit(p, h).margin
    ok(n === margin[0] && d === margin[1], 'invariant')
  }
  return { margin, low, high }
}

// Every ray margin increases with focus height by 1 - blockerX/viewerX.
export function minimumTarget(p, desired = 0) {
  validate(p)
  ok(int(desired, 0, 1000), 'desired')
  const feasible = (target) => model({ ...p, target })(desired, 1) !== null
  let a = -1,
    b = 5000
  if (!feasible(b)) return null
  while (b - a > 1) {
    const mid = (a + b) >> 1
    if (feasible(mid)) b = mid
    else a = mid
  }
  return b
}

// Exact reachable interval under the grid and adjacent rise limits alone.
export function structuralIssue(p) {
  validate(p)
  const g = p.grid
  let lo = 0,
    hi = 20000
  for (const [i, [, , , l, u, a, b]] of p.rows.entries()) {
    const gapLo = Math.ceil(a / g) * g,
      gapHi = Math.floor(b / g) * g
    if (gapLo > gapHi) return { row: i, reason: 'rise', lo: gapLo, hi: gapHi }
    lo = Math.max(lo + gapLo, Math.ceil(l / g) * g)
    hi = Math.min(hi + gapHi, Math.floor(u / g) * g)
    if (lo > hi) return { row: i, reason: 'level', lo, hi }
  }
  return null
}

export function csv(p, h) {
  const { rays } = audit(p, h)
  const data = [
    [
      'row',
      'distance_mm',
      'platform_mm',
      'rise_mm',
      'eye_mm',
      'focus_mm',
      'layout',
      'obstacle',
      'obstacle_x_mm',
      'obstacle_top_mm',
      'margin_num_mm',
      'margin_den',
    ],
  ]
  rays.forEach((r, i) => {
    const [x, e] = p.rows[i]
    const values = r
      ? [r.type + '-' + (r.index + 1), r.distance, r.z, ...fraction(r.n, r.d)]
      : ['', '', '', '', '']
    data.push([i + 1, x, h[i], i ? h[i] - h[i - 1] : '', h[i] + e, p.target, p.layout, ...values])
  })
  return data.map((row) => row.join(',')).join('\n') + '\n'
}
