const MAP_SIZE = 4096;
const TILE_COUNT = MAP_SIZE * MAP_SIZE;
const idx = (x: number, y: number) => y * MAP_SIZE + x;

let obstacles: Uint8Array | null = null;
let flowDirs: Int8Array | null = null;
let flowCosts: Float32Array | null = null;
let jpsH: Uint32Array | null = null;
let jpsV: Uint32Array | null = null;
const dirtyTiles = new Set<string>();
const performanceMetrics = { flowTime: 0, pathTime: 0, jpsTime: 0 };

let simParams = {
  flowUpdateHz: 60,
  incrementalThreshold: 32,
  separationStrength: 50,
  speedMultiplier: 100,
};

const COST_INFINITY = 1e30;
const DX = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const DY = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);

const flowHeapData: Array<[number, number, number]> = [];
const flowHeapPos = new Int32Array(TILE_COUNT);
flowHeapPos.fill(-1);

function flowHeapPush(cost: number, x: number, y: number) {
  const i = idx(x, y);
  if (flowHeapPos[i] >= 0) {
    const p = flowHeapPos[i];
    if (flowHeapData[p][0] <= cost) return;
    flowHeapData[p][0] = cost;
    flowSiftUp(p);
    return;
  }
  const n = flowHeapData.length;
  flowHeapData.push([cost, x, y]);
  flowHeapPos[i] = n;
  flowSiftUp(n);
}

function flowHeapPop(): [number, number, number] | undefined {
  if (flowHeapData.length === 0) return undefined;
  const top = flowHeapData[0];
  flowHeapPos[idx(top[1], top[2])] = -1;
  const last = flowHeapData.pop()!;
  if (flowHeapData.length > 0) {
    flowHeapData[0] = last;
    flowHeapPos[idx(last[1], last[2])] = 0;
    flowSiftDown(0);
  }
  return top;
}

function flowSiftUp(n: number) {
  while (n > 0) {
    const parent = (n - 1) >> 1;
    if (flowHeapData[parent][0] <= flowHeapData[n][0]) break;
    const tmp = flowHeapData[parent];
    flowHeapData[parent] = flowHeapData[n];
    flowHeapData[n] = tmp;
    flowHeapPos[idx(flowHeapData[parent][1], flowHeapData[parent][2])] = parent;
    flowHeapPos[idx(flowHeapData[n][1], flowHeapData[n][2])] = n;
    n = parent;
  }
}

function flowSiftDown(n: number) {
  const len = flowHeapData.length;
  while (true) {
    let smallest = n;
    const left = (n << 1) + 1;
    const right = left + 1;
    if (left < len && flowHeapData[left][0] < flowHeapData[smallest][0]) smallest = left;
    if (right < len && flowHeapData[right][0] < flowHeapData[smallest][0]) smallest = right;
    if (smallest === n) break;
    const tmp = flowHeapData[smallest];
    flowHeapData[smallest] = flowHeapData[n];
    flowHeapData[n] = tmp;
    flowHeapPos[idx(flowHeapData[smallest][1], flowHeapData[smallest][2])] = smallest;
    flowHeapPos[idx(flowHeapData[n][1], flowHeapData[n][2])] = n;
    n = smallest;
  }
}

function flowHeapReset() {
  for (let k = 0; k < flowHeapData.length; k++) {
    flowHeapPos[idx(flowHeapData[k][1], flowHeapData[k][2])] = -1;
  }
  flowHeapData.length = 0;
}

const pathHeapData: Array<[number, number, number]> = [];
const pathHeapPos = new Int32Array(TILE_COUNT);
pathHeapPos.fill(-1);

function pathHeapPush(f: number, g: number, x: number, y: number) {
  const i = idx(x, y);
  if (pathHeapPos[i] >= 0) {
    const p = pathHeapPos[i];
    if (pathHeapData[p][0] <= f) return;
    pathHeapData[p][0] = f;
    pathHeapData[p][1] = g;
    pathHeapData[p][2] = i;
    pathSiftUp(p);
    return;
  }
  const n = pathHeapData.length;
  pathHeapData.push([f, g, i]);
  pathHeapPos[i] = n;
  pathSiftUp(n);
}

function pathHeapPop(): [number, number, number] | undefined {
  if (pathHeapData.length === 0) return undefined;
  const top = pathHeapData[0];
  pathHeapPos[top[2]] = -1;
  const last = pathHeapData.pop()!;
  if (pathHeapData.length > 0) {
    pathHeapData[0] = last;
    pathHeapPos[last[2]] = 0;
    pathSiftDown(0);
  }
  return top;
}

function pathSiftUp(n: number) {
  while (n > 0) {
    const parent = (n - 1) >> 1;
    if (pathHeapData[parent][0] <= pathHeapData[n][0]) break;
    const tmp = pathHeapData[parent];
    pathHeapData[parent] = pathHeapData[n];
    pathHeapData[n] = tmp;
    pathHeapPos[pathHeapData[parent][2]] = parent;
    pathHeapPos[pathHeapData[n][2]] = n;
    n = parent;
  }
}

function pathSiftDown(n: number) {
  const len = pathHeapData.length;
  while (true) {
    let smallest = n;
    const left = (n << 1) + 1;
    const right = left + 1;
    if (left < len && pathHeapData[left][0] < pathHeapData[smallest][0]) smallest = left;
    if (right < len && pathHeapData[right][0] < pathHeapData[smallest][0]) smallest = right;
    if (smallest === n) break;
    const tmp = pathHeapData[smallest];
    pathHeapData[smallest] = pathHeapData[n];
    pathHeapData[n] = tmp;
    pathHeapPos[pathHeapData[smallest][2]] = smallest;
    pathHeapPos[pathHeapData[n][2]] = n;
    n = smallest;
  }
}

function pathHeapReset() {
  for (let k = 0; k < pathHeapData.length; k++) {
    pathHeapPos[pathHeapData[k][2]] = -1;
  }
  pathHeapData.length = 0;
}

const closed = new Uint8Array(TILE_COUNT);
const gArr = new Float32Array(TILE_COUNT);
const parentArr = new Int32Array(TILE_COUNT);

function octileHeuristic(x1: number, y1: number, x2: number, y2: number): number {
  const dx = Math.abs(x1 - x2);
  const dy = Math.abs(y1 - y2);
  return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
}

function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE;
}

function computeJpsRow(y: number) {
  if (!obstacles || !jpsH) return;
  let count = 0;
  for (let x = 0; x < MAP_SIZE; x++) {
    const i = idx(x, y);
    if (obstacles[i] !== 0) {
      count = 0;
      jpsH[i] = 0;
    } else {
      count++;
      jpsH[i] = count;
    }
  }
  count = 0;
  for (let x = MAP_SIZE - 1; x >= 0; x--) {
    const i = idx(x, y);
    if (obstacles[i] !== 0) {
      count = 0;
    } else {
      count++;
      if (count < jpsH[i]) jpsH[i] = count;
    }
  }
}

function computeJpsCol(x: number) {
  if (!obstacles || !jpsV) return;
  let count = 0;
  for (let y = 0; y < MAP_SIZE; y++) {
    const i = idx(x, y);
    if (obstacles[i] !== 0) {
      count = 0;
      jpsV[i] = 0;
    } else {
      count++;
      jpsV[i] = count;
    }
  }
  count = 0;
  for (let y = MAP_SIZE - 1; y >= 0; y--) {
    const i = idx(x, y);
    if (obstacles[i] !== 0) {
      count = 0;
    } else {
      count++;
      if (count < jpsV[i]) jpsV[i] = count;
    }
  }
}

function precomputeJps() {
  for (let y = 0; y < MAP_SIZE; y++) computeJpsRow(y);
  for (let x = 0; x < MAP_SIZE; x++) computeJpsCol(x);
}

function invalidateJps(cx: number, cy: number, radius: number) {
  const yStart = Math.max(0, cy - radius);
  const yEnd = Math.min(MAP_SIZE - 1, cy + radius);
  for (let y = yStart; y <= yEnd; y++) computeJpsRow(y);
  const xStart = Math.max(0, cx - radius);
  const xEnd = Math.min(MAP_SIZE - 1, cx + radius);
  for (let x = xStart; x <= xEnd; x++) computeJpsCol(x);
}

const DEFAULT_RADIUS = 4096;
const INCREMENTAL_RADIUS = 256;

function seedApproximateFlowGlobal(targets: Array<{ x: number; y: number }>) {
  if (!obstacles || !flowCosts || !flowDirs) return;
  const obs = obstacles;
  const costs = flowCosts;
  const dirs = flowDirs;
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const i = idx(x, y);
      if (obs[i] !== 0) {
        costs[i] = COST_INFINITY;
        dirs[i] = -1;
        continue;
      }
      let bestCost = COST_INFINITY;
      let bestDir = -1;
      for (let t = 0; t < targets.length; t++) {
        const tx = targets[t].x;
        const ty = targets[t].y;
        const dx = Math.abs(x - tx);
        const dy = Math.abs(y - ty);
        const approx = Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
        if (approx < bestCost) {
          bestCost = approx;
          let ddx = 0;
          let ddy = 0;
          if (tx > x) ddx = 1;
          else if (tx < x) ddx = -1;
          if (ty > y) ddy = 1;
          else if (ty < y) ddy = -1;
          if (ddx === 1 && ddy === 1) bestDir = 1;
          else if (ddx === 0 && ddy === 1) bestDir = 2;
          else if (ddx === -1 && ddy === 1) bestDir = 3;
          else if (ddx === -1 && ddy === 0) bestDir = 4;
          else if (ddx === -1 && ddy === -1) bestDir = 5;
          else if (ddx === 0 && ddy === -1) bestDir = 6;
          else if (ddx === 1 && ddy === -1) bestDir = 7;
          else if (ddx === 1 && ddy === 0) bestDir = 0;
        }
      }
      costs[i] = bestCost;
      dirs[i] = bestDir;
    }
  }
}

function seedApproximateFlow(targets: Array<{ x: number; y: number }>, minX: number, minY: number, maxX: number, maxY: number, costs: Float32Array, dirs: Int8Array) {
  if (!obstacles) return;
  const obs = obstacles;
  const stride = maxX - minX + 1;
  const bIdx = (x: number, y: number) => (y - minY) * stride + (x - minX);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const gi = idx(x, y);
      if (obs[gi] !== 0) continue;
      let bestCost = COST_INFINITY;
      let bestDir = -1;
      for (let t = 0; t < targets.length; t++) {
        const tx = targets[t].x;
        const ty = targets[t].y;
        const dx = Math.abs(x - tx);
        const dy = Math.abs(y - ty);
        const approx = Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
        if (approx < bestCost) {
          bestCost = approx;
          let ddx = 0;
          let ddy = 0;
          if (tx > x) ddx = 1;
          else if (tx < x) ddx = -1;
          if (ty > y) ddy = 1;
          else if (ty < y) ddy = -1;
          if (ddx === 1 && ddy === 1) bestDir = 1;
          else if (ddx === 0 && ddy === 1) bestDir = 2;
          else if (ddx === -1 && ddy === 1) bestDir = 3;
          else if (ddx === -1 && ddy === 0) bestDir = 4;
          else if (ddx === -1 && ddy === -1) bestDir = 5;
          else if (ddx === 0 && ddy === -1) bestDir = 6;
          else if (ddx === 1 && ddy === -1) bestDir = 7;
          else if (ddx === 1 && ddy === 0) bestDir = 0;
        }
      }
      const bi = bIdx(x, y);
      costs[bi] = bestCost;
      dirs[bi] = bestDir;
    }
  }
}

function runDijkstraBbox(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  targets: Array<{ x: number; y: number }>,
  bboxCosts: Float32Array,
  bboxDirs: Int8Array,
  costs: Float32Array,
  dirs: Int8Array,
  seedFromGlobal: boolean
) {
  if (!obstacles) return;
  const obs = obstacles;
  const stride = maxX - minX + 1;
  const bIdx = (x: number, y: number) => (y - minY) * stride + (x - minX);

  flowHeapReset();

  for (let t = 0; t < targets.length; t++) {
    const tx = targets[t].x;
    const ty = targets[t].y;
    if (tx < minX || tx > maxX || ty < minY || ty > maxY) continue;
    const gi = idx(tx, ty);
    if (obs[gi] !== 0) continue;
    const bi = bIdx(tx, ty);
    bboxCosts[bi] = 0;
    bboxDirs[bi] = -1;
    flowHeapPush(0, tx, ty);
  }

  if (seedFromGlobal && costs && dirs) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const bi = bIdx(x, y);
        const gi = idx(x, y);
        if (obs[gi] !== 0) continue;
        for (let d = 0; d < 8; d++) {
          const nx = x + DX[d];
          const ny = y + DY[d];
          if (!inBounds(nx, ny)) continue;
          if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY) continue;
          const ng = idx(nx, ny);
          if (costs[ng] < COST_INFINITY) {
            const step = (d % 2 === 1) ? Math.SQRT2 : 1.0;
            const cand = costs[ng] + step;
            if (cand < bboxCosts[bi]) {
              bboxCosts[bi] = cand;
              bboxDirs[bi] = ((d + 4) % 8) as number;
            }
          }
        }
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const bi = bIdx(x, y);
      if (bboxCosts[bi] < COST_INFINITY) {
        flowHeapPush(bboxCosts[bi], x, y);
      }
    }
  }

  while (flowHeapData.length > 0) {
    const node = flowHeapPop()!;
    const c = node[0];
    const x = node[1];
    const y = node[2];
    const bi = bIdx(x, y);
    if (c > bboxCosts[bi]) continue;
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inBounds(nx, ny)) continue;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      const ni = idx(nx, ny);
      if (obs[ni] !== 0) continue;
      if (d === 1 || d === 3 || d === 5 || d === 7) {
        const mx = x + DX[d];
        const my = y;
        const px = x;
        const py = y + DY[d];
        if (obs[idx(mx, my)] !== 0 && obs[idx(px, py)] !== 0) continue;
      }
      const stepCost = (d % 2 === 1) ? Math.SQRT2 : 1.0;
      const nc = c + stepCost;
      const nbi = bIdx(nx, ny);
      if (nc < bboxCosts[nbi]) {
        bboxCosts[nbi] = nc;
        bboxDirs[nbi] = ((d + 4) % 8) as number;
        flowHeapPush(nc, nx, ny);
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const gi = idx(x, y);
      const bi = bIdx(x, y);
      if (bboxCosts[bi] < COST_INFINITY) {
        costs[gi] = bboxCosts[bi];
        dirs[gi] = bboxDirs[bi];
      }
    }
  }
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  switch (msg.type) {
    case 'INIT': {
      const sab = msg.buffer as SharedArrayBuffer;
      obstacles = new Uint8Array(sab, 0, TILE_COUNT);
      flowDirs = new Int8Array(sab, TILE_COUNT, TILE_COUNT);
      flowCosts = new Float32Array(sab, 2 * TILE_COUNT, TILE_COUNT);
      jpsH = new Uint32Array(sab, 6 * TILE_COUNT, TILE_COUNT);
      jpsV = new Uint32Array(sab, 10 * TILE_COUNT, TILE_COUNT);
      dirtyTiles.clear();
      self.postMessage({ type: 'INIT_OK', timestamp: Date.now() });
      break;
    }
    case 'SET_PARAMS': {
      if (msg.params) {
        simParams = { ...simParams, ...msg.params };
      }
      self.postMessage({ type: 'PARAMS_SET', timestamp: Date.now() });
      break;
    }
    case 'SET_OBSTACLE': {
      const { x, y, isObstacle } = msg;
      const i = idx(x, y);
      if (obstacles) obstacles[i] = isObstacle ? 1 : 0;
      if (flowDirs) flowDirs[i] = -1;
      if (flowCosts) flowCosts[i] = COST_INFINITY;
      dirtyTiles.add(x + ',' + y);
      self.postMessage({ type: 'OBSTACLE_SET', data: { x, y, isObstacle }, timestamp: Date.now() });
      break;
    }
    case 'PRECOMPUTE_JPS': {
      const t0 = performance.now();
      precomputeJps();
      const t1 = performance.now();
      performanceMetrics.jpsTime = t1 - t0;
      self.postMessage({ type: 'JPS_READY', data: { timeMs: t1 - t0 }, timestamp: Date.now() });
      break;
    }
    case 'INVALIDATE_JPS': {
      const { cx, cy, radius } = msg;
      const t0 = performance.now();
      invalidateJps(cx, cy, radius);
      const t1 = performance.now();
      self.postMessage({ type: 'JPS_INVALIDATED', data: { tiles: (2 * radius) * (2 * radius), timeMs: t1 - t0 }, timestamp: Date.now() });
      break;
    }
    case 'COMPUTE_FLOW_FIELD': {
      const targets = msg.targets as Array<{ x: number; y: number }>;
      const t0 = performance.now();
      if (!obstacles || !flowCosts || !flowDirs) break;
      const obs = obstacles;
      const costs = flowCosts;
      const dirs = flowDirs;

      seedApproximateFlowGlobal(targets);

      let minX = MAP_SIZE;
      let minY = MAP_SIZE;
      let maxX = 0;
      let maxY = 0;
      for (let t = 0; t < targets.length; t++) {
        if (targets[t].x < minX) minX = targets[t].x;
        if (targets[t].y < minY) minY = targets[t].y;
        if (targets[t].x > maxX) maxX = targets[t].x;
        if (targets[t].y > maxY) maxY = targets[t].y;
      }
      minX = Math.max(0, minX - DEFAULT_RADIUS);
      minY = Math.max(0, minY - DEFAULT_RADIUS);
      maxX = Math.min(MAP_SIZE - 1, maxX + DEFAULT_RADIUS);
      maxY = Math.min(MAP_SIZE - 1, maxY + DEFAULT_RADIUS);

      const bboxW = maxX - minX + 1;
      const bboxH = maxY - minY + 1;
      const bboxSize = bboxW * bboxH;
      const bboxCosts = new Float32Array(bboxSize);
      const bboxDirs = new Int8Array(bboxSize);
      bboxCosts.fill(COST_INFINITY);
      bboxDirs.fill(-1);

      seedApproximateFlow(targets, minX, minY, maxX, maxY, bboxCosts, bboxDirs);

      runDijkstraBbox(minX, minY, maxX, maxY, targets, bboxCosts, bboxDirs, costs, dirs, false);

      let reachableCount = 0;
      let unreachableCount = 0;
      let obstacleCount = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const i = idx(x, y);
          if (obs[i] !== 0) obstacleCount++;
          else if (costs[i] < COST_INFINITY && dirs[i] >= 0) reachableCount++;
          else unreachableCount++;
        }
      }

      const t1 = performance.now();
      performanceMetrics.flowTime = t1 - t0;
      const dirtySize = dirtyTiles.size;
      dirtyTiles.clear();
      const tx0 = targets.length > 0 ? targets[0].x : 0;
      const ty0 = targets.length > 0 ? targets[0].y : 0;
      self.postMessage({
        type: 'FLOW_FIELD_READY',
        data: {
          targets: targets.length,
          timeMs: t1 - t0,
          dirty: dirtySize,
          tiles: bboxSize,
          bbox: { minX, minY, maxX, maxY },
          stats: {
            targetX: tx0,
            targetY: ty0,
            bboxMinX: minX,
            bboxMinY: minY,
            bboxMaxX: maxX,
            bboxMaxY: maxY,
            reachableCount,
            unreachableCount,
            obstacleCount,
            computeTimeMs: t1 - t0,
            lastUpdated: Date.now(),
          },
        },
        timestamp: Date.now(),
      });
      break;
    }
    case 'INCREMENTAL_UPDATE': {
      const t0 = performance.now();
      if (!obstacles || !flowCosts || !flowDirs) break;
      const obs = obstacles;
      const costs = flowCosts;
      const dirs = flowDirs;

      const dirtyList: Array<{ x: number; y: number }> = [];
      dirtyTiles.forEach((key) => {
        const parts = key.split(',');
        dirtyList.push({ x: parseInt(parts[0]), y: parseInt(parts[1]) });
      });
      dirtyTiles.clear();
      if (dirtyList.length === 0) {
        self.postMessage({ type: 'INCREMENTAL_DONE', data: { timeMs: 0, tiles: 0 }, timestamp: Date.now() });
        break;
      }

      const targets = msg.targets || [];
      const tx0 = targets.length > 0 ? targets[0].x : 0;
      const ty0 = targets.length > 0 ? targets[0].y : 0;

      const radius = INCREMENTAL_RADIUS;
      let minX = MAP_SIZE;
      let minY = MAP_SIZE;
      let maxX = 0;
      let maxY = 0;
      for (let t = 0; t < dirtyList.length; t++) {
        const { x, y } = dirtyList[t];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      minX = Math.max(0, minX - radius);
      minY = Math.max(0, minY - radius);
      maxX = Math.min(MAP_SIZE - 1, maxX + radius);
      maxY = Math.min(MAP_SIZE - 1, maxY + radius);

      const bboxSize = (maxX - minX + 1) * (maxY - minY + 1);
      const bboxCosts = new Float32Array(bboxSize);
      const bboxDirs = new Int8Array(bboxSize);
      bboxCosts.fill(COST_INFINITY);
      bboxDirs.fill(-1);

      runDijkstraBbox(minX, minY, maxX, maxY, targets, bboxCosts, bboxDirs, costs, dirs, true);

      let reachableCount = 0;
      let unreachableCount = 0;
      let obstacleCount = 0;
      const stride = maxX - minX + 1;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const gi = idx(x, y);
          if (obs[gi] !== 0) {
            obstacleCount++;
          } else {
            const bi = (y - minY) * stride + (x - minX);
            if (bboxCosts[bi] < COST_INFINITY && bboxDirs[bi] >= 0) {
              reachableCount++;
            } else {
              unreachableCount++;
            }
          }
        }
      }

      const tiles = (maxX - minX + 1) * (maxY - minY + 1);
      const t1 = performance.now();
      self.postMessage({
        type: 'INCREMENTAL_DONE',
        data: {
          timeMs: t1 - t0,
          tiles,
          dirty: dirtyList.length,
          stats: {
            targetX: tx0,
            targetY: ty0,
            bboxMinX: minX,
            bboxMinY: minY,
            bboxMaxX: maxX,
            bboxMaxY: maxY,
            reachableCount,
            unreachableCount,
            obstacleCount,
            computeTimeMs: t1 - t0,
            lastUpdated: Date.now(),
          },
        },
        timestamp: Date.now(),
      });
      break;
    }
    case 'FIND_PATH': {
      const { from, to } = msg;
      const t0 = performance.now();
      if (!obstacles || !jpsH || !jpsV) break;
      const obs = obstacles;
      const jpH = jpsH;
      const jpV = jpsV;
      const fromIdx = idx(from.x, from.y);
      const toIdx = idx(to.x, to.y);
      closed.fill(0);
      gArr.fill(COST_INFINITY);
      parentArr.fill(-1);
      pathHeapReset();
      gArr[fromIdx] = 0;
      pathHeapPush(octileHeuristic(from.x, from.y, to.x, to.y), 0, from.x, from.y);
      let found = false;
      while (pathHeapData.length > 0) {
        const node = pathHeapPop()!;
        const ci = node[2];
        if (closed[ci]) continue;
        closed[ci] = 1;
        if (ci === toIdx) {
          found = true;
          break;
        }
        const cx = ci % MAP_SIZE;
        const cy = (ci - cx) / MAP_SIZE;
        const cg = gArr[ci];
        for (let d = 0; d < 8; d++) {
          const isCardinal = (d % 2 === 0);
          if (isCardinal) {
            const dx = DX[d];
            const dy = DY[d];
            const jumpDist = dx !== 0 ? jpH[ci] - 1 : jpV[ci] - 1;
            if (jumpDist <= 0) continue;
            let tx = cx;
            let ty = cy;
            let walked = 0;
            while (walked < jumpDist) {
              tx += dx;
              ty += dy;
              walked++;
              const ni = idx(tx, ty);
              if (obs[ni] !== 0) break;
              const ng = cg + walked;
              if (ng < gArr[ni]) {
                gArr[ni] = ng;
                parentArr[ni] = ((cx - tx) << 16) | (cy - ty);
                const h = octileHeuristic(tx, ty, to.x, to.y);
                pathHeapPush(ng + h, ng, tx, ty);
              }
              if (ni === toIdx) break;
            }
          } else {
            const dx = DX[d];
            const dy = DY[d];
            const nx = cx + dx;
            const ny = cy + dy;
            if (!inBounds(nx, ny)) continue;
            const ni = idx(nx, ny);
            if (obs[ni] !== 0) continue;
            const mx = cx + dx;
            const my = cy;
            const px = cx;
            const py = cy + dy;
            if (obs[idx(mx, my)] !== 0 && obs[idx(px, py)] !== 0) continue;
            const stepCost = Math.SQRT2;
            const ng = cg + stepCost;
            if (ng < gArr[ni]) {
              gArr[ni] = ng;
              parentArr[ni] = ((cx - nx) << 16) | (cy - ny);
              const h = octileHeuristic(nx, ny, to.x, to.y);
              pathHeapPush(ng + h, ng, nx, ny);
            }
          }
        }
      }
      const path: Array<{ x: number; y: number }> = [];
      if (found) {
        let cx = to.x;
        let cy = to.y;
        path.push({ x: cx, y: cy });
        let ci = toIdx;
        while (ci !== fromIdx) {
          const p = parentArr[ci];
          if (p === -1) break;
          const dx = (p >> 16) & 0xffff;
          const dy = p & 0xffff;
          cx += dx;
          cy += dy;
          ci = idx(cx, cy);
          path.push({ x: cx, y: cy });
        }
        path.reverse();
      }
      const waypoints: Array<{ x: number; y: number }> = [];
      if (path.length > 0) {
        waypoints.push(path[0]);
        for (let i = 1; i < path.length - 1; i++) {
          const prev = path[i - 1];
          const curr = path[i];
          const next = path[i + 1];
          const ddx1 = curr.x - prev.x;
          const ddy1 = curr.y - prev.y;
          const ddx2 = next.x - curr.x;
          const ddy2 = next.y - curr.y;
          if (ddx1 * ddy2 !== ddx2 * ddy1) {
            waypoints.push(curr);
          }
        }
        if (path.length > 1) waypoints.push(path[path.length - 1]);
      }
      const t1 = performance.now();
      performanceMetrics.pathTime = t1 - t0;
      self.postMessage({ type: 'PATH_RESULT', data: { path: waypoints, timeMs: t1 - t0 }, timestamp: Date.now() });
      break;
    }
  }
};
