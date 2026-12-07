# Rubik's Cube Solver — make.fun bounty `rubiks-cube-solver-01-run-20261206`

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/CheezyIcons/rubiks-cube-solver-20261207/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/CheezyIcons/rubiks-cube-solver-20261207/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

Bounty: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206

<!-- NOTE: thay OWNER bằng tên repo GitHub thật trong 2 badge rank/reward khi tạo repo lúc nộp. -->

A 3×3 Rubik's Cube solver written from scratch in TypeScript (Node 22, no
dependencies, no network), implementing **Kociemba's two-phase algorithm**
(the published algorithm behind the well-known `cubejs` / `kociemba`
solvers) with my own cube model, coordinate tables and search.

## How it works

- **Cube model** (`solver.ts`): cubie representation (corner/edge permutation
  + orientation), facelet I/O in Kociemba order (U,R,F,D,L,B), move tables.
- **Coordinates**: twist (2187), flip (2048), FR→BR slice (11880),
  URF→DLF (20160), UR→DF (20160), UR→UL (1320), UB→DF (1320), parity.
  Pruning tables are built at runtime by BFS (about 2–5 s, deterministic).
- **Search**: phase 1 (iterative deepening, ≤ 22 moves) + phase 2, with a
  node budget instead of a time budget (deterministic: the same input always
  produces the same output). Each cube is solved in **3 orientations** and
  the shortest solution wins — reorienting the cube finds shorter paths the
  house baseline (first solution ≤ 22 in one orientation) misses.
- **Driver** (`main.ts`): reads `/input/<id>/cube.txt` for `i001`–`i010`,
  writes `/output/<id>/solution.txt` (moves separated by spaces + `\n`).
  Node budget: 9,000,000 nodes per cube (3,000,000 per orientation), with a
  fallback re-solve at maxLength 26 if no solution is found.

## Results (practice set, 10 cubes, 16–18 move scrambles)

| | this solver | house baseline (two-phase 1.0.0) |
|---|---|---|
| Score | **647,940** | 585,405 |
| Mean solution length | 20.1 moves | 21.7 moves |
| Total time | ~13 s of 60 s wall | ~3 s |
| Repo size | 26,713 bytes | — |

Per cube: i001 21, i002 20, i003 21, i004 20, i005 19, i006 19, i007 21,
i008 19, i009 20, i010 21 moves. All 10 solutions verified solved by the
kit's own checker; two independent runs produce byte-identical outputs.

Budget sweep (practice): 3M nodes/cube → 632,790 (~7.5 s); 9M → 647,940
(~13 s); 12M → 647,940 (~20 s); 18M → 677,154 (~26 s). 9M was chosen:
it beats the baseline by 62,535 while keeping the slowest execution at
~22% of the 60 s wall (the kit advises about a third).

## Run it

```
node main.ts            # uses /input and /output
MAKEFUN_INPUT_DIR=... MAKEFUN_OUTPUT_DIR=... node main.ts
```

Node 22, no install step, no network, no clock reads — the search budget
is counted in nodes, never in seconds.

## Attribution

The two-phase algorithm is Herbert Kociemba's (published 1992); this code
is an independent implementation written for this bounty — no library
source (cubejs, kociemba, min2phase) is vendored or used at runtime.
