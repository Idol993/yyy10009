import { idx, getObstacleView, getJpsHView, getJpsVView } from "./shared-buffer";

const MAP_SIZE = 4096;
const TILE_COUNT = MAP_SIZE * MAP_SIZE;
const SQRT2 = Math.SQRT2;
const SQRT2_MINUS_1 = SQRT2 - 1;

const DIR_DX = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const DIR_DY = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);
const DIR_COST = new Float32Array([1.0, SQRT2, 1.0, SQRT2, 1.0, SQRT2, 1.0, SQRT2]);

let closed: Uint8Array | null = null;
let gCost: Float32Array | null = null;
let parentDir: Int8Array | null = null;

function ensureArrays(): void {
  if (closed === null) {
    closed = new Uint8Array(TILE_COUNT);
    gCost = new Float32Array(TILE_COUNT);
    parentDir = new Int8Array(TILE_COUNT);
  }
}

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax < bx ? bx - ax : ax - bx;
  const dy = ay < by ? by - ay : ay - by;
  const dmin = dx < dy ? dx : dy;
  const dmax = dx < dy ? dy : dx;
  return dmax + SQRT2_MINUS_1 * dmin;
}

function heapPush(heap: number[][], f: number, x: number, y: number): void {
  heap.push([f, x, y]);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p][0] <= heap[i][0]) break;
    const tmp = heap[p];
    heap[p] = heap[i];
    heap[i] = tmp;
    i = p;
  }
}

function heapPop(heap: number[][]): number[] | undefined {
  if (heap.length === 0) return undefined;
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    const n = heap.length;
    let i = 0;
    while (true) {
      const l = (i << 1) + 1;
      const r = l + 1;
      let s = i;
      if (l < n && heap[l][0] < heap[s][0]) s = l;
      if (r < n && heap[r][0] < heap[s][0]) s = r;
      if (s === i) break;
      const tmp = heap[s];
      heap[s] = heap[i];
      heap[i] = tmp;
      i = s;
    }
  }
  return top;
}

export function findPath(
  sab: SharedArrayBuffer,
  from: { x: number; y: number },
  to: { x: number; y: number }
): Array<{ x: number; y: number }> {
  ensureArrays();
  const obstacles = getObstacleView(sab);
  const jpsH = getJpsHView(sab);
  const jpsV = getJpsVView(sab);

  const sx = from.x;
  const sy = from.y;
  const tx = to.x;
  const ty = to.y;

  if (sx < 0 || sx >= MAP_SIZE || sy < 0 || sy >= MAP_SIZE) return [];
  if (tx < 0 || tx >= MAP_SIZE || ty < 0 || ty >= MAP_SIZE) return [];

  const startIdx = idx(sx, sy);
  const goalIdx = idx(tx, ty);

  if (obstacles[startIdx] || obstacles[goalIdx]) return [];

  if (startIdx === goalIdx) return [{ x: sx, y: sy }];

  closed!.fill(0);
  gCost!.fill(Infinity);
  parentDir!.fill(-1);

  const heap: number[][] = [];
  gCost![startIdx] = 0;
  heapPush(heap, octile(sx, sy, tx, ty), sx, sy);

  let found = false;

  while (heap.length > 0) {
    const node = heapPop(heap)!;
    const fx = node[1];
    const fy = node[2];
    const fi = idx(fx, fy);

    if (closed![fi]) continue;
    closed![fi] = 1;

    if (fi === goalIdx) {
      found = true;
      break;
    }

    const currentG = gCost![fi];

    for (let d = 0; d < 8; d++) {
      const ddx = DIR_DX[d];
      const ddy = DIR_DY[d];

      if ((d & 1) === 1) {
        const side1i = idx(fx + ddx, fy);
        const side2i = idx(fx, fy + ddy);
        const side1Blocked =
          fx + ddx < 0 ||
          fx + ddx >= MAP_SIZE ||
          obstacles[side1i] !== 0;
        const side2Blocked =
          fy + ddy < 0 ||
          fy + ddy >= MAP_SIZE ||
          obstacles[side2i] !== 0;
        if (side1Blocked && side2Blocked) continue;

        const nx = fx + ddx;
        const ny = fy + ddy;

        if (nx < 0 || nx >= MAP_SIZE || ny < 0 || ny >= MAP_SIZE) continue;

        const ni = idx(nx, ny);
        if (obstacles[ni]) continue;

        const ng = currentG + DIR_COST[d];
        if (ng < gCost![ni]) {
          gCost![ni] = ng;
          parentDir![ni] = d;
          const h = octile(nx, ny, tx, ty);
          heapPush(heap, ng + h, nx, ny);
        }
      } else {
        let jumpDist: number;
        if (d === 0 || d === 4) {
          jumpDist = jpsH[fi];
        } else {
          jumpDist = jpsV[fi];
        }

        if (jumpDist === 0) {
          const nx = fx + ddx;
          const ny = fy + ddy;
          if (nx < 0 || nx >= MAP_SIZE || ny < 0 || ny >= MAP_SIZE) continue;
          const ni = idx(nx, ny);
          if (obstacles[ni]) continue;
          const ng = currentG + DIR_COST[d];
          if (ng < gCost![ni]) {
            gCost![ni] = ng;
            parentDir![ni] = d;
            const h = octile(nx, ny, tx, ty);
            heapPush(heap, ng + h, nx, ny);
          }
        } else {
          for (let step = 1; step <= jumpDist; step++) {
            const nx = fx + ddx * step;
            const ny = fy + ddy * step;

            if (nx < 0 || nx >= MAP_SIZE || ny < 0 || ny >= MAP_SIZE) break;

            const ni = idx(nx, ny);
            if (obstacles[ni]) break;

            const ng = currentG + DIR_COST[d] * step;
            if (ng < gCost![ni]) {
              gCost![ni] = ng;
              parentDir![ni] = d;
              const h = octile(nx, ny, tx, ty);
              heapPush(heap, ng + h, nx, ny);
            }

            if (ni === goalIdx) break;
          }
        }
      }
    }
  }

  if (!found) return [];

  const path: Array<{ x: number; y: number }> = [];
  let cx = tx;
  let cy = ty;

  while (cx !== sx || cy !== sy) {
    path.push({ x: cx, y: cy });
    const ci = idx(cx, cy);
    const pd = parentDir![ci];
    if (pd < 0) break;
    cx -= DIR_DX[pd];
    cy -= DIR_DY[pd];
  }

  path.push({ x: sx, y: sy });
  path.reverse();
  return path;
}
