import {
  idx,
  getObstacleView,
  getFlowDirView,
  getFlowCostView,
} from "./shared-buffer";

const MAP_SIZE = 4096;
const TILE_COUNT = MAP_SIZE * MAP_SIZE;

const DIR_DX = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const DIR_DY = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);
const DIR_COST = new Float32Array([1.0, 1.414, 1.0, 1.414, 1.0, 1.414, 1.0, 1.414]);

const COST_INFINITY = 1e30;

interface HeapNode {
  i: number;
  cost: number;
}

class BinaryHeap {
  private data: HeapNode[] = [];
  private pos: Int32Array;

  constructor() {
    this.pos = new Int32Array(TILE_COUNT).fill(-1);
  }

  get size(): number {
    return this.data.length;
  }

  push(i: number, cost: number): void {
    if (this.pos[i] >= 0) {
      this.decreaseKey(i, cost);
      return;
    }
    const n = this.data.length;
    this.data.push({ i, cost });
    this.pos[i] = n;
    this.siftUp(n);
  }

  pop(): HeapNode | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    this.pos[top.i] = -1;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.pos[last.i] = 0;
      this.siftDown(0);
    }
    return top;
  }

  decreaseKey(i: number, newCost: number): void {
    const p = this.pos[i];
    if (p < 0) return;
    if (this.data[p].cost <= newCost) return;
    this.data[p].cost = newCost;
    this.siftUp(p);
  }

  reset(): void {
    this.data.length = 0;
    this.pos.fill(-1);
  }

  private siftUp(n: number): void {
    while (n > 0) {
      const parent = (n - 1) >> 1;
      if (this.data[parent].cost <= this.data[n].cost) break;
      this.swap(parent, n);
      n = parent;
    }
  }

  private siftDown(n: number): void {
    const len = this.data.length;
    while (true) {
      let smallest = n;
      const left = (n << 1) + 1;
      const right = left + 1;
      if (left < len && this.data[left].cost < this.data[smallest].cost) smallest = left;
      if (right < len && this.data[right].cost < this.data[smallest].cost) smallest = right;
      if (smallest === n) break;
      this.swap(smallest, n);
      n = smallest;
    }
  }

  private swap(a: number, b: number): void {
    const tmp = this.data[a];
    this.data[a] = this.data[b];
    this.data[b] = tmp;
    this.pos[this.data[a].i] = a;
    this.pos[this.data[b].i] = b;
  }
}

const heap = new BinaryHeap();
const costBack = new Float32Array(TILE_COUNT);
const dirBack = new Int8Array(TILE_COUNT);

function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE;
}

function dijkstra(
  obstacles: Uint8Array,
  costs: Float32Array,
  dirs: Int8Array,
  targets: Array<{ x: number; y: number }>
): void {
  costBack.fill(COST_INFINITY);
  dirBack.fill(-1);
  heap.reset();

  for (let t = 0; t < targets.length; t++) {
    const ti = idx(targets[t].x, targets[t].y);
    if (obstacles[ti] !== 0) continue;
    costBack[ti] = 0;
    dirBack[ti] = -1;
    heap.push(ti, 0);
  }

  while (heap.size > 0) {
    const node = heap.pop()!;
    const ci = node.i;
    if (node.cost > costBack[ci]) continue;

    const cx = ci % MAP_SIZE;
    const cy = (ci - cx) / MAP_SIZE;

    for (let d = 0; d < 8; d++) {
      const nx = cx + DIR_DX[d];
      const ny = cy + DIR_DY[d];
      if (!inBounds(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (obstacles[ni] !== 0) continue;

      if (d === 1 || d === 3 || d === 5 || d === 7) {
        const mx = cx + DIR_DX[d];
        const my = cy;
        const px = cx;
        const py = cy + DIR_DY[d];
        if (obstacles[idx(mx, my)] !== 0 && obstacles[idx(px, py)] !== 0) continue;
      }

      const newCost = costBack[ci] + DIR_COST[d];
      if (newCost < costBack[ni]) {
        costBack[ni] = newCost;
        dirBack[ni] = (d + 4) & 7;
        heap.push(ni, newCost);
      }
    }
  }

  costs.set(costBack);
  dirs.set(dirBack);
}

export function computeFlowField(
  sab: SharedArrayBuffer,
  targets: Array<{ x: number; y: number }>
): void {
  const obstacles = getObstacleView(sab);
  const costs = getFlowCostView(sab);
  const dirs = getFlowDirView(sab);
  dijkstra(obstacles, costs, dirs, targets);
}

export function incrementalFlowUpdate(
  sab: SharedArrayBuffer,
  dirtyTiles: Array<{ x: number; y: number }>,
  targets: Array<{ x: number; y: number }>
): void {
  if (dirtyTiles.length === 0) return;

  const obstacles = getObstacleView(sab);
  const costs = getFlowCostView(sab);
  const dirs = getFlowDirView(sab);

  costBack.set(costs);
  dirBack.set(dirs);
  heap.reset();

  const radius = 64;
  const visited = new Uint8Array(TILE_COUNT);

  let minX = MAP_SIZE;
  let minY = MAP_SIZE;
  let maxX = 0;
  let maxY = 0;

  for (let t = 0; t < dirtyTiles.length; t++) {
    const { x, y } = dirtyTiles[t];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  minX = Math.max(0, minX - radius);
  minY = Math.max(0, minY - radius);
  maxX = Math.min(MAP_SIZE - 1, maxX + radius);
  maxY = Math.min(MAP_SIZE - 1, maxY + radius);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = idx(x, y);
      costBack[i] = COST_INFINITY;
      dirBack[i] = -1;
      visited[i] = 0;
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = idx(x, y);
      if (obstacles[i] !== 0) continue;
      const cx = x;
      const cy = y;
      for (let d = 0; d < 8; d++) {
        const nx = cx + DIR_DX[d];
        const ny = cy + DIR_DY[d];
        if (!inBounds(nx, ny)) continue;
        const ni = idx(nx, ny);
        if (nx < minX || nx > maxX || ny < minY || ny > maxY) {
          if (costs[ni] < COST_INFINITY && obstacles[i] === 0) {
            const candidate = costs[ni] + DIR_COST[d];
            if (candidate < costBack[i]) {
              costBack[i] = candidate;
              dirBack[i] = (d + 4) & 7;
            }
          }
        }
      }
    }
  }

  for (let t = 0; t < targets.length; t++) {
    const tx = targets[t].x;
    const ty = targets[t].y;
    if (tx >= minX && tx <= maxX && ty >= minY && ty <= maxY) {
      const ti = idx(tx, ty);
      if (obstacles[ti] === 0) {
        costBack[ti] = 0;
        dirBack[ti] = -1;
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = idx(x, y);
      if (costBack[i] < COST_INFINITY) {
        heap.push(i, costBack[i]);
      }
    }
  }

  while (heap.size > 0) {
    const node = heap.pop()!;
    const ci = node.i;
    if (visited[ci]) continue;
    if (node.cost > costBack[ci]) continue;
    visited[ci] = 1;

    const cx = ci % MAP_SIZE;
    const cy = (ci - cx) / MAP_SIZE;

    for (let d = 0; d < 8; d++) {
      const nx = cx + DIR_DX[d];
      const ny = cy + DIR_DY[d];
      if (!inBounds(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (obstacles[ni] !== 0) continue;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;

      if (d === 1 || d === 3 || d === 5 || d === 7) {
        const mx = cx + DIR_DX[d];
        const my = cy;
        const px = cx;
        const py = cy + DIR_DY[d];
        if (obstacles[idx(mx, my)] !== 0 && obstacles[idx(px, py)] !== 0) continue;
      }

      const newCost = costBack[ci] + DIR_COST[d];
      if (newCost < costBack[ni]) {
        costBack[ni] = newCost;
        dirBack[ni] = (d + 4) & 7;
        heap.push(ni, newCost);
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = idx(x, y);
      costs[i] = costBack[i];
      dirs[i] = dirBack[i];
    }
  }
}
