"""Exhaustive small-instance check. Run with python3 -B reference.py."""

import json
import math
import random
import subprocess
from collections import Counter
from fractions import Fraction
from itertools import product
from pathlib import Path


SEED = 670103
SAMPLES = 480


def sightlines(section, heights, desired):
    """Evaluate each intersection along the segment from eye to target."""
    target = section["target"]
    bodies = [[], []]
    margins = []
    targets = [0]
    for index, (row, height) in enumerate(zip(section["rows"], heights, strict=True)):
        x, eye, top = row[:3]
        side = index % 2 if section["layout"] == "staggered" else 0
        eye_z = eye + height
        for b, z in bodies[side] + section["rails"]:
            if b < x:
                distance = Fraction(x - b, x)
                margins.append(eye_z + distance * (target - eye_z) - z)
                # Extend the line through the desired clearance back to x=0.
                targets.append(eye_z + (z + desired - eye_z) / distance)
        bodies[side].append((x, height + top))
    return min(margins), math.ceil(max(targets))


def exhaustive(section, desired, counts):
    """Try the Cartesian product, retaining every optimal tuple, including ties."""
    grid = section["grid"]
    rows = section["rows"]
    choices = [range(lo + (-lo % grid), hi + 1, grid) for _, _, _, lo, hi, _, _ in rows]
    best = None
    lowest = 5001
    winners = set()
    for heights in product(*choices):
        counts["candidates"] += 1
        if any(not row[5] <= right - left <= row[6]
               for row, left, right in zip(rows[1:], heights, heights[1:])):
            continue
        counts["feasibleProfiles"] += 1
        margin, required = sightlines(section, heights, desired)
        lowest = min(lowest, required)
        if best is None or margin > best:
            best = margin
            winners = {heights}
        elif margin == best:
            winners.add(heights)
    if not winners:
        counts["infeasible"] += 1
        return {"error": "infeasible"}, None
    counts["negative" if best < 0 else "positive" if best > 0 else "zero"] += 1
    counts["multipleOptima"] += int(len(winners) > 1)
    result = {"margin": [best.numerator, best.denominator]}
    for key, extreme in (("low", min), ("high", max)):
        profile = tuple(map(extreme, zip(*winners)))
        if profile not in winners:
            raise AssertionError((key, "simultaneous extremum absent", section, profile))
        result[key] = list(profile)
    return result, lowest if lowest <= 5000 else None


def fixtures():
    # With staggered rows only the last eye sees a body. The middle floor
    # can take either of two values at the optimum.
    rows = [[1000, 1000, 1100, 0, 0, 0, 0],
            [2000, 1000, 1100, 0, 200, 0, 200],
            [3000, 1000, 1100, 0, 300, 0, 200]]
    base = dict(target=1000, grid=100, layout="staggered", rows=rows, rails=[])

    def optimum(num, den, low, high=None):
        return dict(margin=[num, den], low=low, high=low if high is None else high)

    yield "tie", base, optimum(0, 1, [0, 100, 300], [0, 200, 300])
    yield "aligned", dict(base, layout="aligned"), optimum(-50, 1, [0, 100, 300])
    fixed = [row[:3] + [i * 100] * 2 + row[5:] for i, row in enumerate(rows)]
    yield "rear rail", dict(base, rows=fixed, rails=[[2500, 1000]]), optimum(-100, 3, [0, 100, 200])
    yield "front rail", dict(base, rails=[[500, 1200]]), optimum(-200, 1, [0, 0, 0], [0, 200, 300])
    yield "positive", dict(base, rows=fixed, target=1500), optimum(300, 1, [0, 100, 200])
    yield "target cap", dict(base, rows=fixed, rails=[[2250, 2150]]), optimum(-1000, 1, [0, 100, 200])
    clear = [[x, eye, eye, 0, 0, 0, 0] for x, eye in [(2000, 500), (2500, 500), (3000, 2200)]]
    yield "target floor", dict(base, rows=clear), optimum(1300, 1, [0, 0, 0])
    close = [[x, 1001, 1001, 0, 0, 0, 0] for x in (99998, 99999, 100000)]
    yield "near tie", dict(base, rows=close, rails=[[1, 1001]]), optimum(-99999, 100000, [0, 0, 0])
    for name, bounds in [
        ("empty grid", [[1, 99, 0, 0], [0, 200, 0, 200], [0, 300, 0, 200]]),
        ("empty rise", [[0, 0, 0, 0], [0, 200, 1, 99], [0, 300, 0, 200]]),
        ("chain", [[0, 0, 0, 0], [100, 200, 0, 100], [300, 300, 0, 100]]),
    ]:
        bad = [row[:3] + limits for row, limits in zip(rows, bounds)]
        yield name, dict(base, rows=bad), {"error": "infeasible"}


def generated():
    rng = random.Random(SEED)
    for case in range(SAMPLES):
        n = rng.randint(3, 6)
        grid = rng.choice([5, 17, 25, 50, 75, 101, 250])
        xs = sorted(rng.sample(range(10, 100001), n))
        # Alternate broad stress inputs with lower floors and modest
        # obstructions so the inverse problem often has a finite solution.
        modest = case % 2 == 0
        height = rng.randint(0, (500 if modest else 5000) // grid) * grid
        rows = []
        for i, x in enumerate(xs):
            rise = rng.randint(0, (500 if modest else 1500) // grid) * grid if i else 0
            height += rise
            lo = max(0, height - rng.randrange(2 * grid))
            hi = height + rng.randrange(3 * grid)
            bottom = rng.randint(0, rise)
            ceiling = rng.randint(rise, 1500) if i else 0
            eye = rng.randint(1050, 1200) if modest else rng.randint(500, 2200)
            top = rng.randint(eye, eye + 175 if modest else 2500)
            rows.append([x, eye, top, lo, hi, bottom, ceiling])
        if case % 7 == 0:
            rows[rng.randrange(1, n)][5:] = [1, grid - 1]
        rails = {}
        count = rng.choice([0, 0, 1, 2, 3, 12])
        while len(rails) < count:
            x = rng.randrange(1, xs[-1])
            if x not in xs:
                rails[x] = rng.randint(0, 1500 if modest else rng.choice([5000, 24000]))
        yield f"seeded-{case}", dict(
            grid=grid, rows=rows, rails=[[x, z] for x, z in rails.items()],
            target=rng.choice([0, 900, 5000, rng.randint(0, 5000)]),
            layout=rng.choice(["aligned", "staggered"])
        ), None


def check(name, expected, actual):
    # Exact JSON types and fields matter too. Python equality treats False as 0.
    if json.dumps(expected, sort_keys=True) != json.dumps(actual, sort_keys=True):
        raise AssertionError(f"{name}: expected {expected}, received {actual}")


def corruptions(answers, inverse):
    tie = answers["tie"]
    loss = answers["rear rail"]
    trials = {
        "unreduced": (loss, dict(loss, margin=[-200, 6])),
        "unsigned": (loss, dict(loss, margin=[100, 3])),
        "rounded": (loss, dict(loss, margin=[-33, 1])),
        "negative rejected": (loss, {"error": "infeasible"}),
        "impossible accepted": (answers["chain"], tie),
        "missed least": (tie, dict(tie, low=tie["high"])),
        "missed greatest": (tie, dict(tie, high=tie["low"])),
        "off grid": (tie, dict(tie, low=[0, 150, 300])),
        "rise exceeded": (tie, dict(tie, low=[0, 0, 300])),
        "suboptimal": (tie, dict(tie, low=[0, 100, 200])),
        "layout ignored": (answers["aligned"], tie),
        "rail ignored": (answers["front rail"], tie),
        "cap excluded": (inverse["target cap"], None),
        "one mm too low": (inverse["tie"], 999),
        "nonminimal target": (inverse["target floor"], 1),
        "boolean floor": (tie, dict(tie, low=[False, 100, 300])),
    }
    for name, (expected, altered) in trials.items():
        try:
            check(name, expected, altered)
        except AssertionError:
            continue
        raise AssertionError(f"accepted corruption: {name}")
    return len(trials)


def batch(command, inputs):
    run = subprocess.run(
        ["node", str(Path(__file__).with_name("cli.mjs")), command],
        input=json.dumps(inputs), text=True, stdout=subprocess.PIPE, check=True, timeout=60
    )
    results = json.loads(run.stdout)
    if type(results) is not list or len(results) != len(inputs):
        raise AssertionError(f"{command} must return one answer per case")
    return results


def main():
    cases = [*fixtures(), *generated()]
    counts = Counter()
    answers = {}
    inverse = {}
    requests = []
    rng = random.Random(SEED + 1)
    for name, section, hand in cases:
        counts[section["layout"]] += 1
        counts["withRails"] += bool(section["rails"])
        desired = 0 if hand else rng.choice([0, 25, 100, 1000, rng.randint(0, 1000)])
        requests.append([section, desired])
        answers[name], inverse[name] = exhaustive(section, desired, counts)
        counts["inverseReachable"] += inverse[name] is not None
        if hand:
            check(name, hand, answers[name])
    for name, value in [("target cap", 5000), ("target floor", 0), ("tie", 1000)]:
        check(name, value, inverse[name])
    results = batch("batch", [section for _, section, _ in cases])
    targets = batch("inverse-batch", requests)
    for (name, section, _), result, target, (_, desired) in zip(cases, results, targets, requests, strict=True):
        check(f"{name} {section}", answers[name], result)
        check(f"{name} {section} at desired {desired}", inverse[name], target)
    print(json.dumps(dict(seed=SEED, seeded=SAMPLES, fixtures=len(cases)-SAMPLES,
                          checked=len(cases), inverseChecked=len(targets),
                          corruptionsRejected=corruptions(answers, inverse), **counts),
                     sort_keys=True, separators=(",", ":")))


if __name__ == "__main__":
    main()
