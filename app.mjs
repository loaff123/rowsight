import { solve, minimumTarget, structuralIssue, parse, audit, csv } from './core.mjs'
import { sample, balcony, studio } from './presets.mjs'
import { diagram } from './section.mjs'
const $ = (id) => document.getElementById(id)
const examples = [sample, balcony, studio]
const t = (a, b) => (zh ? b : a)
const sign = (v) => (v > 0 ? '+' : '')
const mm = ([n, d]) =>
  n !== 0 && Math.abs(n / d) < 0.01
    ? sign(n) + (n / d).toPrecision(2)
    : sign(n) + Number((n / d).toFixed(2)) + ''
const gcd = (a, b) => (b ? gcd(b, a % b) : a)
function exact(r) {
  const g = gcd(Math.abs(r.n), r.d)
  return r.n / g + (g === r.d ? '' : '/' + r.d / g)
}
function name(r) {
  if (!r) return '—'
  return (
    (r.type === 'row' ? t('Row ', '第 ') : t('Rail ', '栏杆 ')) +
    (r.index + 1) +
    (zh && r.type === 'row' ? ' 排' : '')
  )
}
let zh = false,
  p,
  answer,
  report,
  h,
  mode,
  selected,
  scenario,
  threshold
function picture() {
  const ray = report.rays[selected]
  const summary =
    t('Row ', '第 ') +
    (selected + 1) +
    t(' · ', ' 排 · ') +
    (ray
      ? name(ray) + t(' limits clearance to ', ' 处净空 ') + exact(ray) + ' mm'
      : t('No modelled obstacle.', '无建模遮挡物。'))
  $('detail').textContent = summary
  $('diagram').setAttribute('aria-label', summary)
  $('diagram').innerHTML = diagram(p, h, report, selected, $('diagram').clientWidth < 580)
  $('viewer').value = selected
  for (const row of $('table').querySelectorAll('tbody tr'))
    row.classList.toggle('selected', row.rowIndex === selected + 1)
}
function show(key, custom, reset = true) {
  mode = key
  h = key === 'manual' ? custom : answer[key]
  report = audit(p, h)
  if (reset) selected = report.worst.viewer
  $('levels').value = h.join(', ')
  $('issue').textContent = ''
  for (const id of ['low', 'high']) $(id).setAttribute('aria-pressed', key === id)
  const stat = (label, v, css = '') => `<div><span>${label}</span><b class="${css}">${v}</b></div>`
  $('stats').innerHTML =
    stat(
      t('Worst gap', '最小净空'),
      mm(report.margin) + ' mm',
      report.margin[0] < 0 ? 'bad' : 'good',
    ) +
    stat(t('Worst view at row', '受限排号'), report.worst.viewer + 1) +
    stat(t('Rear level', '末排标高'), h.at(-1) + ' mm')
  $('section').textContent =
    key === 'manual' ? t('Manual section', '手动剖面') : t('Optimal section', '最优剖面')
  $('metadata').textContent =
    p.rows.length +
    t(' rows · ', ' 排 · ') +
    p.grid +
    t(' mm grid · ', ' 毫米模数 · ') +
    p.rails.length +
    t(p.rails.length === 1 ? ' rail' : ' rails', ' 道栏杆')
  $('viewer').innerHTML = p.rows
    .map((_, i) => `<option value="${i}">${t('Row ', '第 ')}${i + 1}${zh ? ' 排' : ''}</option>`)
    .join('')
  const heads = zh
    ? ['排号', '距离', '最优标高范围', '当前标高', '级差', '眼高标高', '限制物', '净空']
    : ['Row', 'Distance', 'Optimal range', 'Level', 'Rise', 'Eye level', 'Limit', 'Gap']
  $('table').innerHTML =
    '<table><thead><tr>' +
    heads.map((s) => '<th scope="col">' + s + '</th>').join('') +
    '</tr></thead><tbody>' +
    p.rows
      .map(([x, e], i) => {
        const ray = report.rays[i]
        return `<tr><th scope="row">${i + 1}</th><td>${x}</td><td>${answer.low[i]} – ${answer.high[i]}</td><td>${h[i]}</td><td>${i ? h[i] - h[i - 1] : '—'}</td><td>${e + h[i]}</td><td>${name(ray)}</td><td class="${ray?.n < 0 ? 'bad' : 'good'}">${ray ? mm([ray.n, ray.d]) : '—'}</td></tr>`
      })
      .join('') +
    '</tbody></table>'
  picture()
}
function inverse() {
  const field = $('desired')
  if (!field.validity.valid) {
    $('requirement').textContent = t('Enter 0–1000 whole mm.', '请输入 0–1000 的整数。')
    $('apply').disabled = true
    return
  }
  threshold = minimumTarget(p, field.valueAsNumber)
  $('apply').disabled = threshold === null || threshold === p.target
  $('requirement').textContent =
    threshold === null
      ? t('No focus up to 5000 mm meets this gap.', '5000 毫米内没有满足净空的目标高度。')
      : t('Minimum focus height with reoptimised platforms is ', '重新优化后最低目标高度为 ') +
        threshold +
        ' mm.'
}
function compute() {
  answer = solve(p)
  $('slider').value = p.target
  $('target').value = p.target
  $('warn').textContent = ''
  for (const key of ['aligned', 'staggered']) $(key).setAttribute('aria-pressed', key === p.layout)
  $('mask').textContent =
    p.layout === 'aligned'
      ? t('Every earlier row can block the view.', '所有前排均可能遮挡。')
      : t(
          'Only every second row blocks. Check this lateral assumption separately.',
          '仅隔排遮挡。请另行核实横向错位是否足够。',
        )
  show('low')
  inverse()
}
function language() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  document.title = t('RowSight · Theatre sightlines', 'RowSight · 剧场视线设计')
  const labels = {
    edit: ['Edit section', '编辑剖面'],
    lang: ['简中', 'English'],
    headline: ['Theatre sightlines', '剧场视线设计'],
    geometry: ['Seating layout', '座席排列'],
    staggered: ['Staggered', '错排'],
    aligned: ['Aligned', '对齐'],
    targetLabel: ['Focus height (mm)', '目标高度 (mm)'],
    inverse: ['Find a focus height', '反求目标高度'],
    desiredLabel: ['Required gap (mm)', '所需净空 (mm)'],
    apply: ['Use minimum height', '应用最低高度'],
    low: ['Lowest', '最低组合'],
    high: ['Highest', '最高组合'],
    inspect: ['Inspect view', '查看视线'],
    worst: ['Jump to worst', '跳到最差排'],
    tableTitle: ['Row schedule · mm', '各排数据 · 毫米'],
    input: ['Input JSON', '输入 JSON'],
    results: ['Optima', '最优结果'],
    svg: ['Section SVG', '剖面 SVG'],
    csv: ['Export CSV', '导出 CSV'],
    help: [
      'Optimal ranges are linked. Mixing endpoints may fail. Negative gaps mean the ray passes below the obstacle top. Scroll for all columns.',
      '最优标高范围相互关联，混用不同排的端点可能不可行。负值表示视线低于遮挡物顶部。横向滑动查看所有列。',
    ],
    levelsLabel: ['Try levels (mm)', '试算标高 (mm)'],
    verify: ['Check profile', '核验方案'],
    note: [
      'Concept study only. Axes use separate scales. No lateral, access or safety assessment. Reload clears edits.',
      '仅供概念研究。横纵轴比例不同。未评估横向视野、无障碍或安全性。刷新后编辑内容丢失。',
    ],
    editTitle: ['Edit section · mm', '编辑剖面 · 毫米'],
    schema: [
      'Use whole mm. Target 0–5000, grid 5–250. Rows from front to back [distance, low eye, high head, min level, max level, min rise, max rise]. Eye and head are relative to each platform. Rails [distance, absolute top].',
      '全部使用整数毫米。目标 0–5000，模数 5–250。由前往后输入 [距离, 最低眼高, 最高头顶, 最低标高, 最高标高, 最小级差, 最大级差]。眼高和头顶相对平台。栏杆填 [距离, 绝对顶高]。',
    ],
    use: ['Optimise', '优化'],
    cancel: ['Cancel', '取消'],
  }
  for (const [id, v] of Object.entries(labels)) $(id).textContent = t(...v)
  $('sample').innerHTML = examples
    .map(
      (_, i) =>
        `<option value="${i}">${(zh ? ['小剧场', '楼座栏杆', '工作室', '自定义'] : ['Playhouse', 'Balcony rail', 'Studio', 'Custom'])[i]}</option>`,
    )
    .join('')
  $('sample').value = scenario
  $('sample').setAttribute('aria-label', t('Section', '选择剖面'))
  $('eyebrow').textContent =
    scenario === 3 ? t('Custom section', '自定义剖面') : t('Illustrative section', '模拟剖面')
  $('slider').setAttribute('aria-label', $('targetLabel').textContent)
  $('table').setAttribute('aria-label', $('tableTitle').textContent)
  $('legend').innerHTML = (
    zh
      ? ['视线至 F', '限制物', '栏杆', '其他排']
      : ['Sightline to F', 'Limiting obstacle', 'Rail', 'Other rows']
  )
    .map((v) => '<span>' + v + '</span>')
    .join('')
}
function load(i) {
  p = structuredClone(examples[i])
  scenario = i
  language()
  compute()
}
$('sample').onchange = (e) => load(Number(e.target.value))
$('lang').onclick = () => {
  zh = !zh
  language()
  $('mask').textContent = ''
  const prev = [mode, h, selected]
  compute()
  selected = prev[2]
  show(prev[0], prev[1], false)
}
for (const key of ['staggered', 'aligned'])
  $(key).onclick = () => {
    p.layout = key
    compute()
  }
for (const key of ['low', 'high']) $(key).onclick = () => show(key)
$('viewer').onchange = (e) => {
  selected = Number(e.target.value)
  picture()
}
$('worst').onclick = () => {
  selected = report.worst.viewer
  picture()
}
$('desired').oninput = inverse
$('apply').onclick = () => {
  p.target = threshold
  compute()
}
$('slider').oninput = (e) => {
  p.target = e.target.valueAsNumber
  compute()
}
$('target').oninput = (e) => {
  if (!e.target.validity.valid) {
    $('warn').textContent = t(
      'Enter a whole height from 0 to 5000. Last valid section shown.',
      '请输入 0–5000 的整数。当前仍显示上次有效结果。',
    )
    return
  }
  p.target = e.target.valueAsNumber
  compute()
}
$('manual').onsubmit = (e) => {
  e.preventDefault()
  const v = $('levels')
    .value.split(',')
    .map((x) => x.trim())
  try {
    if (!v.every((x) => /^[0-9]+$/.test(x))) throw Error('integer')
    const levels = v.map(Number)
    audit(p, levels)
    show('manual', levels)
    $('section').tabIndex = -1
    $('section').focus()
  } catch (err) {
    $('issue').textContent =
      t(
        'Check row count, grid, levels and rises. Previous result retained.',
        '请检查排数、模数、标高和级差。保留上次结果。',
      ) +
      ' (' +
      err.message +
      ')'
  }
}
$('edit').onclick = () => {
  $('raw').value = JSON.stringify(p, null, 2).replace(/\[\s*\d+(?:,\s*\d+)+\s*\]/g, (s) =>
    s.replace(/\s+/g, ' '),
  )
  $('error').textContent = ''
  $('dialog').showModal()
}
$('cancel').onclick = () => $('dialog').close()
$('use').onclick = () => {
  try {
    const v = parse($('raw').value)
    const failure = structuralIssue(v)
    if (failure) {
      $('error').textContent =
        t('Grid conflict at row ', '模数冲突，排号 ') +
        (failure.row + 1) +
        ' · ' +
        (failure.reason === 'rise' ? t('rise', '级差') : t('level', '标高')) +
        ' ' +
        failure.lo +
        ' > ' +
        failure.hi +
        ' mm'
      return
    }
    examples[3] = v
    load(3)
    $('dialog').close()
  } catch (err) {
    const messages = {
      row: [
        'Check increasing distances (1–100000), eyes (500–2200), tops up to 2500, levels 0–20000, rises 0–1500. First rises must be zero.',
        '检查递增距离 1–100000、眼高 500–2200、头顶不超过 2500、标高 0–20000、级差 0–1500。首排级差均为零。',
      ],
      rail: [
        'Rail distances must be unique, off the rows and inside the section. Top 0–24000.',
        '栏杆应在剖面内，不可与其他栏杆或排重合，顶高 0–24000。',
      ],
      size: ['Use 3–80 rows and up to 12 rails.', '请输入 3–80 排和最多 12 道栏杆。'],
    }
    $('error').textContent =
      t(
        ...(messages[err.message] || [
          'Check JSON fields and integer bounds.',
          '请检查 JSON 字段和整数范围。',
        ]),
      ) +
      ' (' +
      (err instanceof SyntaxError ? 'JSON' : err.message) +
      ')'
  }
}
function download(name, body, type) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([type ? body : JSON.stringify(body, null, 2) + '\n'], {
      type: type || 'application/json',
    }),
  )
  a.download = 'rowsight-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
$('input').onclick = () => download('input.json', p)
$('results').onclick = () => download('optima.json', answer)
$('csv').onclick = () => download(mode + '.csv', csv(p, h), 'text/csv')
$('svg').onclick = () => download('section.svg', diagram(p, h, report, selected), 'image/svg+xml')
load(0)
window.addEventListener('resize', picture)
