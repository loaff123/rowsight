# RowSight

[Try the interactive tool / 在线体验](https://loaff123.github.io/rowsight/)

In a ten-row playhouse, a steady 200 mm rise leaves one sightline 50 mm below a head. Redistributing the platform heights on the same 25 mm grid gives 2.5 mm of clearance in the ideal staggered model. Align the seats and even the best section falls 75 mm short.

RowSight helps venue planners explore which row or rail limits a view, whether a proposed section can improve and how high a point on stage must be to achieve a given gap. All examples are fictional. Use it for concept studies only.

## Try the playhouse

```sh
node cli.mjs demo
node cli.mjs example.json --csv > rows.csv
```

Node 24, no runtime packages. For the browser version run `python3 -m http.server 8000 --bind 127.0.0.1` from the unpacked site or source directory and open http://127.0.0.1:8000/. Calculations stay in the browser. Export before reloading.

1. Choose **Lowest** and inspect row 3. Its eye is 1,475 mm above the datum. The ray passes row 1 at 1,302.5 mm against a 1,300 mm head. Switch to **Highest**. The rear platform rises from 1,750 to 1,800 mm with the same minimum gap.
2. Return to Lowest. Paste `0,150,325,450,700,850,1125,1300,1575,1750` into **Try levels** and press Enter. Raising only row 2 to its highest optimal level cuts row 4's gap to −750/23 mm. Each endpoint vector works as a whole. Mixing the columns can also violate the rise limits.
3. Set the required gap to 25 mm. The minimum focus height is 984 mm with ideal staggering and 1,717 mm with aligned seating. **Use minimum height** reoptimises the entire section. No allowance for tolerances is added.

CSV and SVG describe the displayed profile. **Optima** always exports both optimal profiles. Gaps in the table are rounded. Use the inspector or CSV for fractions. A negative gap means an obstruction. A structural conflict means no allowed platform sequence exists even before checking views.

## Input and output

Use **Edit section** or copy [example.json](example.json). Fields are unique. Dimensions use integer millimetres and inclusive bounds.

| Field | Meaning |
|---|---|
| `target` | Height at horizontal distance zero, 0–5000 |
| `grid` | Platform levels must be multiples of this increment, 5–250 |
| `layout` | `aligned` considers every earlier row. `staggered` considers earlier rows of the same parity only |
| `rows` | 3–80 arrays in front-to-back order, each `[distance, eye, top, minLevel, maxLevel, minRise, maxRise]` |
| `rails` | 0–12 pairs `[distance, absoluteTop]`. Heights 0–24000. Unique positions strictly between the focus and the last row, distinct from row positions |

Distances strictly increase from 1 to at most 100000. Eye (500–2200) and head top (eye to 2500) are offsets above each platform. Levels (0–20000) and rail tops share the focus datum. Rises from the preceding platform are 0–1500, both bounds zero for the first row. All rails in front of the viewer count in either layout.

`node cli.mjs -` reads stdin. Use `--csv` for the lowest profile or `--high` for the highest CSV. The default JSON contains `margin` as a reduced [numerator, denominator] in mm and both `low` and `high` level arrays. A single invalid or structurally impossible section exits nonzero. `batch` reads an array and returns one result per valid section, including `{"error":"infeasible"}` for structural conflicts. `inverse-batch` takes an array of [section, requiredGap] pairs (0–1000 mm), returning whole-mm focus heights or null when unattainable. Invalid syntax or schema fails the batch.

Run `node --test test.mjs` and `python3 -B reference.py`. [Technical report, assumptions and full reproduction](REPORT.md) · [MIT](LICENSE)

## 简体中文

RowSight 用于剧场方案初筛。它计算各排平台标高，找出最差视线被哪一排或哪道栏杆限制，还能反求达到指定净空所需的最低目标高度。所有案例均为模拟剖面。

用 Node 24 运行 `node cli.mjs demo`，或运行 `node cli.mjs example.json --csv > rows.csv` 导出逐排数据。无需安装运行依赖。网页可切换简中，刷新前请先导出。

- 小剧场每排等高递增 200 毫米时，最差净空为 −50 毫米。采用理想错排，重新分配平台标高后可达 +2.5 毫米。切换对齐后，最优值降至 −75 毫米。
- 在最低组合中仅把第 2 排从 100 调到 150 毫米，第 4 排净空就降至 −750/23 毫米。上下界各自构成完整方案，混用时需重新核验。
- 如需 25 毫米净空，错排至少要把目标提高到 984 毫米，对齐则需要 1717 毫米。应用最低高度会重新优化各排。CSV 和 SVG 对应当前剖面，最优结果文件始终包含两套最优解。

参考 [输入样例](example.json)。单位均为整数毫米。目标高度 0–5000，模数 5–250。3–80 排按距离递增填写距离、最低眼高、最高头顶、最低与最高标高、最小与最大级差。眼高和头顶相对本排平台，首排级差均为 0。最多 12 道栏杆，填距离与绝对顶高。负净空表示遮挡，平台约束无解表示无法排出符合标高和级差的剖面。

错排假定只有同奇偶排的观众会遮挡，需另行核实横向错位。图中横纵轴比例不同，净空以精确分数为准。工具未评估建筑规范、安全、无障碍、施工公差或实际人群，不可作为施工依据。运行 `node --test test.mjs` 和 `python3 -B reference.py` 复核。[技术报告与完整复现步骤](REPORT.md)
