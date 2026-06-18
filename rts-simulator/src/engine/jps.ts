import { idx, getJpsHView, getJpsVView, getObstacleView } from "./shared-buffer";

const MAP_SIZE = 4096;

export function precomputeJpsTable(sab: SharedArrayBuffer): void {
  const jpsH = getJpsHView(sab);
  const jpsV = getJpsVView(sab);
  const obstacles = getObstacleView(sab);

  for (let y = 0; y < MAP_SIZE; y++) {
    let dist = 0;
    for (let x = MAP_SIZE - 1; x >= 0; x--) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
        jpsH[i] = 0;
      } else {
        jpsH[i] = dist;
        dist++;
      }
    }
    dist = 0;
    for (let x = 0; x < MAP_SIZE; x++) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
      } else {
        if (dist < jpsH[i]) {
          jpsH[i] = dist;
        }
        dist++;
      }
    }
  }

  for (let x = 0; x < MAP_SIZE; x++) {
    let dist = 0;
    for (let y = MAP_SIZE - 1; y >= 0; y--) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
        jpsV[i] = 0;
      } else {
        jpsV[i] = dist;
        dist++;
      }
    }
    dist = 0;
    for (let y = 0; y < MAP_SIZE; y++) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
      } else {
        if (dist < jpsV[i]) {
          jpsV[i] = dist;
        }
        dist++;
      }
    }
  }
}

export function incrementalJpsUpdate(
  sab: SharedArrayBuffer,
  dirtyTiles: Array<{ x: number; y: number }>
): void {
  const jpsH = getJpsHView(sab);
  const jpsV = getJpsVView(sab);
  const obstacles = getObstacleView(sab);
  const updatedRows = new Set<number>();
  const updatedCols = new Set<number>();

  for (const tile of dirtyTiles) {
    updatedRows.add(tile.y);
    updatedCols.add(tile.x);
  }

  for (const y of updatedRows) {
    let dist = 0;
    for (let x = MAP_SIZE - 1; x >= 0; x--) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
        jpsH[i] = 0;
      } else {
        jpsH[i] = dist;
        dist++;
      }
    }
    dist = 0;
    for (let x = 0; x < MAP_SIZE; x++) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
      } else {
        if (dist < jpsH[i]) {
          jpsH[i] = dist;
        }
        dist++;
      }
    }
  }

  for (const x of updatedCols) {
    let dist = 0;
    for (let y = MAP_SIZE - 1; y >= 0; y--) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
        jpsV[i] = 0;
      } else {
        jpsV[i] = dist;
        dist++;
      }
    }
    dist = 0;
    for (let y = 0; y < MAP_SIZE; y++) {
      const i = idx(x, y);
      if (obstacles[i]) {
        dist = 0;
      } else {
        if (dist < jpsV[i]) {
          jpsV[i] = dist;
        }
        dist++;
      }
    }
  }
}
