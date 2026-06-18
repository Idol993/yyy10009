const MAP_SIZE = 4096;
const TILE_COUNT = MAP_SIZE * MAP_SIZE;

const OBSTACLE_OFFSET = 0;
const OBSTACLE_LENGTH = TILE_COUNT;

const FLOW_DIR_OFFSET = OBSTACLE_OFFSET + OBSTACLE_LENGTH;
const FLOW_DIR_LENGTH = TILE_COUNT;

const FLOW_COST_OFFSET = FLOW_DIR_OFFSET + FLOW_DIR_LENGTH;
const FLOW_COST_LENGTH = TILE_COUNT;

const JPS_H_OFFSET = FLOW_COST_OFFSET + FLOW_COST_LENGTH * 4;
const JPS_H_LENGTH = TILE_COUNT;

const JPS_V_OFFSET = JPS_H_OFFSET + JPS_H_LENGTH * 4;
const JPS_V_LENGTH = TILE_COUNT;

const TOTAL_BYTES = JPS_V_OFFSET + JPS_V_LENGTH * 4;

export type SharedBufferLayout = {
  buffer: SharedArrayBuffer;
  obstacles: Uint8Array;
  flowDirs: Int8Array;
  flowCosts: Float32Array;
  jpsH: Uint32Array;
  jpsV: Uint32Array;
};

export function idx(x: number, y: number): number {
  return y * MAP_SIZE + x;
}

export function createSharedBuffer(): SharedBufferLayout {
  const sab = new SharedArrayBuffer(TOTAL_BYTES);
  return {
    buffer: sab,
    obstacles: getObstacleView(sab),
    flowDirs: getFlowDirView(sab),
    flowCosts: getFlowCostView(sab),
    jpsH: getJpsHView(sab),
    jpsV: getJpsVView(sab),
  };
}

export function getObstacleView(sab: SharedArrayBuffer): Uint8Array {
  return new Uint8Array(sab, OBSTACLE_OFFSET, OBSTACLE_LENGTH);
}

export function getFlowDirView(sab: SharedArrayBuffer): Int8Array {
  return new Int8Array(sab, FLOW_DIR_OFFSET, FLOW_DIR_LENGTH);
}

export function getFlowCostView(sab: SharedArrayBuffer): Float32Array {
  return new Float32Array(sab, FLOW_COST_OFFSET, FLOW_COST_LENGTH);
}

export function getJpsHView(sab: SharedArrayBuffer): Uint32Array {
  return new Uint32Array(sab, JPS_H_OFFSET, JPS_H_LENGTH);
}

export function getJpsVView(sab: SharedArrayBuffer): Uint32Array {
  return new Uint32Array(sab, JPS_V_OFFSET, JPS_V_LENGTH);
}
