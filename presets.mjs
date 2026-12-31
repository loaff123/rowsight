export const sample = {
  target: 900,
  grid: 25,
  layout: 'staggered',
  rows: Array.from({ length: 10 }, (_, i) => [
    4200 + 900 * i,
    1150,
    1300,
    0,
    i ? 1800 : 0,
    i ? 100 : 0,
    i ? 275 : 0,
  ]),
  rails: [[2700, 970]],
}
export const balcony = {
  target: 1100,
  grid: 20,
  layout: 'aligned',
  rows: Array.from({ length: 7 }, (_, i) => [
    5600 + 880 * i,
    1170,
    1300,
    0,
    i ? 1700 : 0,
    i ? 120 : 0,
    i ? 320 : 0,
  ]),
  rails: [
    [4800, 1160],
    [8620, 1950],
  ],
}
export const studio = {
  target: 1200,
  grid: 50,
  layout: 'staggered',
  rows: [
    [3300, 1120, 1280, 0, 0, 0, 0],
    [4250, 1120, 1280, 0, 250, 100, 250],
    [5200, 1120, 1280, 0, 500, 100, 250],
    [6150, 1060, 1350, 450, 550, 0, 200],
    [7400, 1120, 1280, 650, 800, 150, 300],
    [8350, 1120, 1280, 800, 1150, 100, 350],
  ],
  rails: [],
}
