// Scale axes independently. All world coordinates are in millimetres.
export function diagram(p, h, report, selected, compact = false) {
  const w = compact ? 510 : 960,
    height = compact ? 308 : 338
  const { rows, rails, target } = p
  const top = Math.max(target, ...h.map((z, i) => z + rows[i][2]), ...rails.map((r) => r[1]))
  const last = rows.at(-1)[0]
  const sx = (w - 68) / last,
    sy = (height - 85) / (top || 1)
  const x = (d) => 34 + d * sx,
    y = (z) => height - 45 - z * sy
  const line = (a, b, c, d, color, size = 1, extra = '') =>
    `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${color}" stroke-width="${size}" ${extra}/>`
  const dot = (a, b, r, color) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${color}"/>`
  const labels = []
  const text = (a, b, msg, color = '#dce3f5') =>
    labels.push(
      `<text x="${a}" y="${b}" text-anchor="middle" font-family="sans-serif" font-size="${compact ? 17 : 16}" fill="${color}">${msg}</text>`,
    )
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${height}" width="${w}" height="${height}"><rect width="100%" height="100%" fill="#181e32"/>`
  for (let i = 0; i <= 5; i++) {
    const v = y((top * i) / 5)
    s += line(14, v, w - 14, v, '#303851', 1, 'stroke-dasharray="4 5"')
  }
  const ray = report.rays[selected],
    amber = '#ffb54c',
    blue = '#7dcaff'
  const viewer = rows[selected],
    endX = x(viewer[0]),
    endY = y(viewer[1] + h[selected])
  const pitch = (i) =>
    Math.min(
      i ? rows[i][0] - rows[i - 1][0] : rows[i][0],
      i + 1 < rows.length ? rows[i + 1][0] - rows[i][0] : Infinity,
    ) * sx
  let prevX = x(rows[0][0]) - Math.min(34, pitch(0) / 2),
    prevY = y(h[0])
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i],
      a = x(r[0]),
      b = y(h[i]),
      next = i === rows.length - 1 ? w - 8 : (a + x(rows[i + 1][0])) / 2
    s += `<rect x="${prevX}" y="${b}" width="${next - prevX}" height="${height - 37 - b}" fill="#353e59"/>`
    s += line(prevX, prevY, prevX, b, '#a2aed1', 2) + line(prevX, b, next, b, '#a2aed1', 2)
    prevX = next
    prevY = b
    const z = y(h[i] + r[2]),
      eye = y(h[i] + r[1])
    const color = i === selected ? blue : ray?.type === 'row' && ray.index === i ? amber : '#9cadce'
    const thinner = p.layout === 'staggered' && (selected - i) % 2 !== 0
    const radius = Math.max(0.25, Math.min(12, pitch(i) * 0.2, (b - z) * 0.16))
    s += `<g opacity="${thinner ? 0.42 : 1}">`
    s += line(a, b, a, z, color, Math.min(2, radius))
    if (radius >= 3) {
      const d = b - z
      s += `<path d="M${a + radius} ${b - d * 0.58}v${d * 0.26}h${-2.2 * radius}" fill="none" stroke="#6d7b9c" stroke-width="${radius * 0.45}" stroke-linecap="round"/>`
      s += `<path d="M${a} ${z + radius * 2}V${b - d * 0.39}h${-radius * 1.35}V${b - 5}" fill="none" stroke="${color}" stroke-width="${radius * 0.9}" stroke-linecap="round" stroke-linejoin="round"/>`
      s += dot(a, z + radius, radius, color)
    }
    s += dot(a, eye, Math.min(2.2, radius), '#181e32') + '</g>'
  }
  const active = ray?.type === 'rail' ? ray.index : -1
  rails.forEach(([b, z], i) => {
    s += line(x(b), y(0), x(b), y(z), active === i ? amber : '#fc93a3', 4)
    s += line(x(b) - 5, y(z), x(b) + 5, y(z), '#fc93a3', 3)
  })
  s += line(x(0), y(0), x(0), y(target), blue, 2) + line(x(0), y(target), endX, endY, blue, 2.4)
  s += dot(x(0), y(target), 7, blue) + dot(endX, endY, 6, blue) + dot(endX, endY, 2, '#181e32')
  if (ray) {
    const b = x(ray.distance),
      z = y(ray.z)
    s += line(b, z, b, y(ray.z + ray.n / ray.d), amber, 2)
    s += `<circle cx="${b}" cy="${z}" r="7" stroke="${amber}" stroke-width="2.5" fill="none"/>`
  }
  text(34, 24, 'F', blue)
  const keep = [endX]
  text(endX, height - 12, selected + 1, blue)
  rows.forEach(([d], i) => {
    if (keep.every((v) => Math.abs(v - x(d)) > 28)) {
      text(x(d), height - 12, i + 1)
      keep.push(x(d))
    }
  })
  return s + labels.join('') + '</svg>'
}
