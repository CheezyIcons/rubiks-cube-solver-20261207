// solver.ts — Herbert Kociemba's two-phase algorithm for the 3x3x3 cube,
// implemented in this session for the make.fun Rubik's Cube solver bounty.
// The algorithm itself is Kociemba's published work (as in his Cube Explorer,
// the cubejs port and min2phase); the code below is my own implementation.
// Deterministic by construction: every search is bounded by a node count,
// never by the wall clock, so two runs on the same input write identical bytes.

export const FACES = 'URFDLB';

// ---------------------------------------------------------------- cube model
// Corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB.
// Edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR, 9 FL, 10 BL, 11 BR.
// A move number is face * 3 + power (0 = quarter turn, 1 = half, 2 = counter-quarter).

type Move = { cp: number[]; co: number[]; ep: number[]; eo: number[] };

// The six face turns as cubie permutations and orientation changes
// (Kociemba's standard definitions: the geometry of the cube, identical in
// every correct implementation).
const BASIC: Move[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// Facelet positions (0-based) of each cubie in Kociemba's 54-letter string:
// faces in order U, R, F, D, L, B, nine facelets each, row by row.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor(o?: Cube) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone(): Cube {
    return new Cube(this);
  }
  cornerMultiply(m: Move): Cube {
    const cp = new Array<number>(8);
    const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }
  edgeMultiply(m: Move): Cube {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }
  turn(m: number): Cube {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }
  apply(moves: number[]): Cube {
    for (const m of moves) this.turn(m);
    return this;
  }
  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++)
      for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++)
      for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2,
      );
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

export const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---------------------------------------------------------------- coordinates
// Kociemba's two-phase coordinates. Phase 1 drives the cube into the subgroup
// H = <U, D, R2, F2, L2, B2> (all corners/edges oriented, slice edges in the
// middle layer); phase 2 solves inside H.

function cnk(n: number, k: number): number {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
}
function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}
function rotateLeft(a: number[], l: number, r: number): void {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
}
function rotateRight(a: number[], l: number, r: number): void {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
}

// A permutation index for the cubies start..end of the corners or the edges:
// index = combination part * (maxOur+1)! + factoradic part. The combination
// part counts where those cubies sit; the factoradic part counts their order.
// (The standard scheme: the same index every two-phase implementation uses.)
function permIndex(corners: boolean, start: number, end: number, fromEnd = false) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array<number>(maxOur + 1).fill(0);
  return {
    set(cube: Cube, index: number): Cube {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = (cube as unknown as Record<string, number[]>)[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[maxOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube: Cube): number {
      const perm = (cube as unknown as Record<string, number[]>)[name];
      for (let i = 0; i <= maxOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += cnk(maxAll - j, x + 1);
            our[maxOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube: Cube, v: number): Cube {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = v % 3;
        v = (v / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube: Cube, v: number): Cube {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = v % 2;
        v = (v / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permIndex(true, 0, 5),
  URtoUL: permIndex(false, 0, 2),
  UBtoDF: permIndex(false, 3, 5),
  URtoDF: permIndex(false, 0, 5),
  FRtoBR: permIndex(false, 8, 11, true),
};

function cornerParity(cube: Cube): number {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
}

// ---------------------------------------------------------------- tables
const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// The moves allowed after a move of face f: no face twice running, and
// opposite faces only in the order U-then-D, R-then-L, F-then-B.
const NEXT1: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2: Int8Array[] = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

type Tables = {
  twist: Int32Array;
  flip: Int32Array;
  FRtoBR: Int32Array;
  URFtoDLF: Int32Array;
  URtoDF: Int32Array;
  URtoUL: Int32Array;
  UBtoDF: Int32Array;
  merge: Int32Array;
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  sliceURFtoDLFParity: Uint8Array;
  sliceURtoDFParity: Uint8Array;
};
let T: Tables | null = null;

function buildMoveTable(corners: boolean, coord: keyof typeof COORD, size: number): Int32Array {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        (cube as unknown as Record<string, (m: Move) => Cube>)[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      (cube as unknown as Record<string, (m: Move) => Cube>)[apply](BASIC[j]);
    }
  }
  return table;
}

// Breadth-first pruning table: table[i] = moves from i to the solved state
// (255 = unvisited). Queue-based, each state expanded once.
function buildPruningTable(size: number, moves: number[], next: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  let done = 1;
  while (head < tail && done < size) {
    const i = queue[head++];
    const d = table[i];
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d + 1;
        queue[tail++] = j;
        done++;
      }
    }
  }
  return table;
}

export function initTables(): Tables {
  if (T !== null) return T;
  const twist = buildMoveTable(true, 'twist', N_TWIST);
  const flip = buildMoveTable(false, 'flip', N_FLIP);
  const FRtoBR = buildMoveTable(false, 'FRtoBR', N_FRtoBR);
  const URFtoDLF = buildMoveTable(true, 'URFtoDLF', N_URFtoDLF);
  const URtoDF = buildMoveTable(false, 'URtoDF', N_URtoDF);
  const URtoUL = buildMoveTable(false, 'URtoUL', N_URtoUL);
  const UBtoDF = buildMoveTable(false, 'UBtoDF', N_UBtoDF);
  const merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            bad = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  const sliceTwist = buildPruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1;
    const tw = (i / N_SLICE1) | 0;
    return twist[tw * 18 + m] * N_SLICE1 + ((FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  const sliceFlip = buildPruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1;
    const fl = (i / N_SLICE1) | 0;
    return flip[fl * 18 + m] * N_SLICE1 + ((FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  const sliceURFtoDLFParity = buildPruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (URFtoDLF[c * 18 + m] * N_SLICE2 + FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  const sliceURtoDFParity = buildPruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (URtoDF[c * 18 + m] * N_SLICE2 + FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T = { twist, flip, FRtoBR, URFtoDLF, URtoDF, URtoUL, UBtoDF, merge, sliceTwist, sliceFlip, sliceURFtoDLFParity, sliceURtoDFParity };
  return T;
}

// ---------------------------------------------------------------- the search
// Phase 1 by iterative deepening into H, then phase 2 inside the moves left.
// Keeps the shortest solution found until the node budget is spent. The
// baseline stops at its FIRST solution of at most 22 moves, seen from one
// side of the cube; this driver searches longer, from three sides, and keeps
// the best — that is the whole edge over the house baseline.

function solveOriented(cube: Cube, maxLength: number, nodes: number): { moves: number[] | null; spent: number } {
  const t = initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best: number[] | null = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip: number, twist: number, slice: number): number =>
    Math.max(t.sliceFlip[N_SLICE1 * flip + slice], t.sliceTwist[N_SLICE1 * twist + slice]);
  const dist2 = (urtodf: number, urftodlf: number, frtobr: number, parity: number): number =>
    Math.max(
      t.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
      t.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
    );

  function phase2(depth: number, togo: number, urtodf: number, urftodlf: number, frtobr: number, parity: number, last: number): boolean {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          t.URtoDF[urtodf * 18 + m],
          t.URFtoDLF[urftodlf * 18 + m],
          t.FRtoBR[frtobr * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      )
        return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1: number): void {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = t.URFtoDLF[urftodlf * 18 + m];
      frtobr = t.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = t.URtoUL[urtoul * 18 + m];
      ubtodf = t.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = t.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        t.flip[flip * 18 + m],
        t.twist[twist * 18 + m],
        (t.FRtoBR[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, spent: Math.min(spent, nodes) };
}

// ---------------------------------------------------------------- orientations
// Three views of the cube: the U/D axis as given, and the R/L and F/B axes
// turned up. A view is a whole-cube rotation, applied to the facelet string
// by its 3D slot permutation (a rotation moves facelets between slots, and
// within a face too — a plain block copy does not parse). A move of the
// rotated cube maps back by the inverse face permutation, same power:
// turning a physical face clockwise is the same operation in either view.

// Slot geometry: slot 9f+3r+c has a 3D position and an outward normal.
// (x = right, y = up, z = out of the front face; verified against the kit's
// facelet tables: every corner/edge facelet lands on its named cubie.)
const FACE_NORM = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];
function slotCoord(f: number, r: number, c: number): [number[], number[]] {
  const n = FACE_NORM[f];
  let p: number[];
  if (f === 0) p = [c - 1, 1, r - 1];
  else if (f === 1) p = [1, 1 - r, 1 - c];
  else if (f === 2) p = [c - 1, 1 - r, 1];
  else if (f === 3) p = [c - 1, -1, 1 - r];
  else if (f === 4) p = [-1, 1 - r, c - 1];
  else p = [1 - c, 1 - r, -1];
  return [p, n];
}
const SLOT_KEY = new Map<string, number>();
for (let s = 0; s < 54; s++) {
  const f = (s / 9) | 0;
  const r = ((s % 9) / 3) | 0;
  const c = s % 3;
  const [p, n] = slotCoord(f, r, c);
  SLOT_KEY.set(`${p[0]},${p[1]},${p[2]}|${n[0]},${n[1]},${n[2]}`, s);
}

// The two rotations, as (p) -> p' and their inverses:
// O1: R up, L down (90 degrees about the F-B axis): (x, y, z) -> (-y, x, z).
// O2: F up, B down (90 degrees about the R-L axis): (x, y, z) -> (x, z, -y).
const ROTATIONS: { rot: (p: number[]) => number[]; inv: (p: number[]) => number[] }[] = [
  { rot: (p) => [p[0], p[1], p[2]], inv: (p) => [p[0], p[1], p[2]] },
  { rot: (p) => [-p[1], p[0], p[2]], inv: (p) => [p[1], -p[0], p[2]] },
  { rot: (p) => [p[0], p[2], -p[1]], inv: (p) => [p[0], -p[2], p[1]] },
];

// The rotated facelet string: new slot j holds the facelet that was at the
// slot the inverse rotation sends j to.
// The rotated facelet string: new slot j holds the facelet that was at the
// slot the inverse rotation sends j to. Then the letters are renamed by the
// rotation's face map (old face f is now called R(f)): after a space rotation
// the face now on top is the old R face, so its centre still reads 'R' until
// it is renamed to 'U' — without this the string fails the centre check.
const FACE_RENAME: number[][] = ROTATIONS.map((R) => {
  const m = new Array<number>(6);
  for (let f = 0; f < 6; f++) {
    const rn = R.rot(FACE_NORM[f]);
    for (let g = 0; g < 6; g++) {
      if (rn[0] === FACE_NORM[g][0] && rn[1] === FACE_NORM[g][1] && rn[2] === FACE_NORM[g][2]) m[f] = g;
    }
  }
  return m;
});

export function rotateFacelets(s: string, o: number): string {
  if (o === 0) return s;
  const inv = ROTATIONS[o].inv;
  const rename = FACE_RENAME[o];
  const out = new Array<string>(54);
  for (let j = 0; j < 54; j++) {
    const f = (j / 9) | 0;
    const r = ((j % 9) / 3) | 0;
    const c = j % 3;
    const [p, n] = slotCoord(f, r, c);
    const ip = inv(p);
    const inode = inv(n);
    const src = SLOT_KEY.get(`${ip[0]},${ip[1]},${ip[2]}|${inode[0]},${inode[1]},${inode[2]}`);
    const ch = s[src as number];
    out[j] = FACES[rename[FACES.indexOf(ch)]];
  }
  return out.join('');
}

// A move on new face g turns the physical face now at position g, which in
// the original cube is the face f with rot(normal f) = normal g.
const FACE_UNMAP: number[][] = ROTATIONS.map((R) => {
  const m = new Array<number>(6);
  for (let g = 0; g < 6; g++) {
    for (let f = 0; f < 6; f++) {
      const rn = R.rot(FACE_NORM[f]);
      if (rn[0] === FACE_NORM[g][0] && rn[1] === FACE_NORM[g][1] && rn[2] === FACE_NORM[g][2]) m[g] = f;
    }
  }
  return m;
});

export function unmapMoves(moves: number[], orientation: number): number[] {
  const u = FACE_UNMAP[orientation];
  return moves.map((m) => u[(m / 3) | 0] * 3 + (m % 3));
}

// ---------------------------------------------------------------- entry point
// Solves one cube: tries the three orientations, keeps the shortest answer.
// nodeBudget is the total node budget for the cube, split evenly. maxLength
// caps the answer (22 = the baseline's cap; longer answers never pay, since
// the baseline already answers at 22 and a longer one scores less).
export function solveCube(facelets: string, nodeBudget: number, maxLength = 22): { moves: number[] | null; spent: number } {
  initTables();
  const per = Math.max(1, (nodeBudget / 3) | 0);
  let best: number[] | null = null;
  let spent = 0;
  for (let o = 0; o < 3; o++) {
    const relabelled = rotateFacelets(facelets, o);
    const cube = Cube.fromFacelets(relabelled);
    if (cube === null) continue;
    const r = solveOriented(cube, maxLength, per);
    spent += r.spent;
    if (r.moves !== null) {
      const moves = o === 0 ? r.moves : unmapMoves(r.moves, o);
      if (best === null || moves.length < best.length) best = moves;
    }
  }
  return { moves: best, spent };
}
