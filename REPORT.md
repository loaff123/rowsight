# RowSight technical report

## Design question

Which platform levels maximise the smallest vertical gap above an obstacle, given a fixed focus and discrete buildable levels? A section with a negative optimum is still informative. It measures the remaining shortfall and identifies a view to inspect.

[AACT's theatre planning guide](https://aact.org/sites/default/files/2025-03/will-it-make-a-theatre-aact.pdf#page=83) discusses staggered seats and seeing past two rows. [FIFA stadium guidelines, §2.3.3](https://publications.fifa.com/fr/football-stadiums-guidelines/general-process-guidelines/design/stadium-bowl/) explain the eye-based C-value and fixed obstructions. RowSight measures residual clearance above a specified head top or barrier. A C-value guideline cannot be used directly as the requested residual. The need for a small offline optimisation tool in actual venues is a hypothesis.

The problem is limited to a vertical section through one point. Ideal staggering ignores the adjacent row and every other opposite-parity row. It requires independent verification in plan. A single low eye and high head per row represent conservative envelopes. They have no assigned probability. The model omits head movement, viewing angles, multiple stage points, floor edges, circulation, wheelchair spaces and safety checks. A zero gap is tangency. Even positive results require a site assessment.

## Computation

`core.mjs` is shared by the CLI and browser. `app.mjs` handles input and exports. `section.mjs` renders the selected ray from the audited geometry with independent axis scales and schematic figures. The numeric schedule is authoritative, especially for crowded or nearly coincident rows.

For viewer j at distance x, platform h, eye offset e, focus height f and obstacle (b,z), the signed gap is

```text
g = f + (h + e − f) b / x − z
```

Take the minimum over every applicable obstacle before each viewer. For a requested fraction t, let q = ceil(t x). For a row i at b with top offset c the exact constraint is

```text
b h[j] ≥ x h[i] + (c − f) x + (f − e) b + q.
```

For a rail, replace the first two terms on the right with (z − f) x. Adjacent rise bounds give two additional directed inequalities. Each variable bound is monotone in its predecessor. Start at the snapped lower bounds and propagate increases to the next grid level until every inequality holds. By induction no move crosses any feasible profile. A ceiling breach proves impossibility. Reverse edges, round down and propagate decreases from the ceilings to obtain the greatest vector. Recheck rail bounds at the end. Both sweeps terminate on a finite grid. Per threshold there are O(n² + nr) constraints for n rows and r rails, with at most 4001 distinct levels per row. Dense cases can cost more than the timings below.

The sum D of maximum snapped rises from i to j bounds h[j] − h[i]. For a row arc `b h[j] ≥ x h[i] + K`, x > b. If the required rise already exceeds D, raising i cannot help. In reverse, `(x − b) h[i] ≤ b D − K` directly caps the blocker. This avoids slow one-step propagation in the 80-row fixed-rise regression.

All gaps lie in [−24000, 22200] and have integer numerators over viewer distance. Binary search on multiples of 1/M, with M the last distance, gives a half-open bracket of width 1/M. Each viewer distance contributes at most one candidate in the bracket. Sort candidates by cross products and find the last feasible one. The true optimum must be among them. Audit both extremal witnesses independently of propagation. Products to compare gaps are bounded by 2.4 × 10^14, below the exact integer limit 2^53. Division before rounding is safe here too. For an integer numerator of this size, the floating error scaled back by the divisor is well below one unit. Integral quotients are representable. Input limits are part of this guarantee.

Raising f increases each gap by (1 − b/x) per mm for a fixed profile. Binary search over 0–5000 therefore gives the first feasible integer focus for a requested gap, reoptimising platforms at each step.

## Checks and results

All sections are synthetic. No field or user trials were conducted. Gates were set before implementation. Reject any mismatch, infeasible witness, regression against a valid baseline, or budget breach.

- **Independent enumeration** required at least 400 cases and eight detected corruptions. Python Fraction arithmetic enumerated 48,330 candidate profiles and found 21,110 structurally feasible profiles. All 491 sections matched for both forward and inverse results, including 72 impossible sections and 349 with multiple optima. Of the optima, 321 were negative, one zero and 97 positive. The inverse was attainable in 198 cases. All 16 corruptions were rejected. See [summary](evidence/reference.json) and `reference.py`, seed 670103.
- **Paired evaluation** required at least 200 sections and three stresses. Seed 1380931411 generated 240 sections of 5–36 rows, balanced over regular, mixed and constrained levels, two seating layouts and the presence of rails. Four additional 80-row sections exercise loose and tight bounds, 5 and 250 mm grids and up to 12 rails. Same inputs, one CPU, 5 CPU seconds per method per section, aggregate peak RSS below 384 MiB. [Measurements and retained examples](evidence/benchmark.json) include the generator IDs. Stresses count for timing only.
- **Interaction** required a working bilingual subpath with keyboard input, mobile and desktop layouts, reload, downloads, invalid input handling and no console or resource failures. [Chromium results](evidence/browser.txt) cover four widths from 320 to 1366 px and 12 axe scans. The script checks unresolved colour contrasts separately. This is partial accessibility evidence. Other engines, assistive devices and physical phones remain untested.

| Baseline | Pairs | Strict wins for solver | Ties | Median gain (mm) | Nonnegative baseline → solver |
|---|---:|---:|---:|---:|---:|
| Original feasible section | 240 | 239 | 1 | 99.398 | 9 → 34 |
| Best feasible constant rise | 160 | 158 | 2 | 51.502 | 11 → 27 |
| Best improving single-row moves to convergence | 240 | 229 | 11 | 37.400 | 15 → 34 |

The constant-rise search includes all starting levels. Disjoint rise bounds exclude it on 80 sections. Local search can only improve strictly by lifting the limiting viewer or lowering its row blocker. It tries all legal such moves, without sideways moves. The global solver can move groups together. **206 of 240 optima still had an obstruction.** In sample 0, even the best gap was −481090/8629 mm. Gains describe this input generator only.

Linux x86-64, AMD EPYC 9V74, Node 24.22.3. Peak RSS was 55,932 KiB. Maximum CPU times in fixed execution order were 4.020, 36.148, 523.252 and 27.570 ms for original, uniform, local and exact respectively. Exact p95 was 3.887 ms versus 0.504 ms for local search. These single runs include warm-up effects. They establish budget compliance on the recorded inputs only.

## Reproduction

Use Bash in a clean source directory with [these versions](runtime.lock). Choose an available CPU if CPU 0 is unavailable. The comparison omits timing and memory, which vary.

```sh
set -eo pipefail
node --test test.mjs
node cli.mjs demo | cmp - evidence/demo.json
python3 -B reference.py | cmp - evidence/reference.json
taskset -c 0 node benchmark.mjs > ../rerun.json
node - <<'JS'
const a=require('./evidence/benchmark.json'), b=require('../rerun.json')
delete a.measurements
delete b.measurements
require('node:assert/strict').deepEqual(a,b)
JS
python3 -B release.py ../dist
```

Optional browser replay with Chromium on PATH as chromium, using a fresh directory for tools.

```sh
python3 -m venv ../qa-env
../qa-env/bin/python -m pip install -r requirements.txt
mkdir ../qa-js
cp qa/package*.json ../qa-js/
npm ci --prefix ../qa-js --ignore-scripts --no-audit --no-fund
../qa-env/bin/python -B browser.py ../shots --axe ../qa-js/node_modules/axe-core/axe.min.js
```

The MIT distribution contains original source, fictional fixtures and measurements. No third-party assets or runtime libraries ship on the site. Test dependencies only are Playwright (Apache-2.0), greenlet (MIT and PSF-2.0), pyee (MIT), typing_extensions (PSF-2.0) and axe-core (MPL-2.0). Reference wheel checksums are in qa/wheels.sha256.
