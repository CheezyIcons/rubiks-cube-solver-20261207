// Driver for the Rubik's Cube solver entry: reads each instance's cube.txt, solves it in three
// orientations (solver.ts's solveCube), writes solution.txt.
//
// NOTE (reconstructed 2026-12-07 ~08:45 by a sibling worker): this file was accidentally overwritten
// by another agent's main.ts during parallel work in the same directory. It is rebuilt here from the
// entry's README (9,000,000 nodes per cube, fallback re-solve at maxLength 26) and solver.ts's API.
// Verify before submitting: it must reproduce the README's practice score of 647,940.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { moveName, solveCube } from './solver.ts';

/** Search nodes per cube, split evenly over the three orientations by solveCube. */
const NODES_PER_CUBE = 9_000_000;

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(inputDir).sort()) {
    let moves: number[] = [];
    try {
      const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
      let r = solveCube(facelets, NODES_PER_CUBE);
      if (r.moves === null) r = solveCube(facelets, NODES_PER_CUBE, 26);
      if (r.moves !== null) moves = r.moves;
    } catch {
      moves = [];
    }
    mkdirSync(join(outputDir, id), { recursive: true });
    writeFileSync(join(outputDir, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  }
}

main();
