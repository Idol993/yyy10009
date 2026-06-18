import { createSharedBuffer } from './shared-buffer';
import type { SharedBufferLayout } from './shared-buffer';
import { createUnits } from './unit-system';
import type { Building, Unit, FlowStats, SimParams } from './types';
import useGameStore from '../store';

const MAP_SIZE = 4096;

type EngineState = {
  ready: boolean;
  worker: Worker | null;
  sabLayout: SharedBufferLayout | null;
  units: Unit[];
  buildings: Building[];
  listeners: Set<() => void>;
  lastTargets: Array<{ x: number; y: number }>;
  pendingUnitCount: number | null;
  dirtyTileCount: number;
  flowUpdateScheduled: boolean;
  flowUpdateTimer: number | null;
  forceFullOnNextCompute: boolean;
  lastFlowComputeTime: number;
};

const state: EngineState = {
  ready: false,
  worker: null,
  sabLayout: null,
  units: [],
  buildings: [],
  listeners: new Set(),
  lastTargets: [{ x: Math.floor(MAP_SIZE / 2), y: Math.floor(MAP_SIZE / 2) }],
  pendingUnitCount: null,
  dirtyTileCount: 0,
  flowUpdateScheduled: false,
  flowUpdateTimer: null,
  forceFullOnNextCompute: false,
  lastFlowComputeTime: 0,
};

let currentFlowStats: FlowStats | null = null;

function notify() {
  state.listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // empty
    }
  });
}

function send(msg: unknown) {
  if (state.worker) state.worker.postMessage(msg);
}

export function getEngineWorker() {
  return state.worker;
}

export function getEngineSabLayout() {
  return state.sabLayout;
}

export function getEngineUnits() {
  return state.units;
}

export function getEngineBuildings() {
  return state.buildings;
}

export function isEngineReady() {
  return state.ready;
}

export function sendToWorker(msg: unknown) {
  send(msg);
}

export function subscribeEngine(listener: () => void) {
  state.listeners.add(listener);
  return () => state.listeners.delete(listener);
}

export function getFlowStats() {
  return currentFlowStats;
}

export function setSimParamsEngine(params: Partial<SimParams>) {
  const store = useGameStore.getState();
  const next: SimParams = { ...store.simParams, ...params };
  store.setSimParams(next);
  send({ type: 'SET_PARAMS', params: next });
}

function executeFlowCompute() {
  if (!state.worker) return;
  state.flowUpdateScheduled = false;
  state.flowUpdateTimer = null;
  state.lastFlowComputeTime = performance.now();

  const store = useGameStore.getState();
  const threshold = store.simParams.incrementalThreshold;

  if (state.forceFullOnNextCompute || state.dirtyTileCount > threshold) {
    send({ type: 'COMPUTE_FLOW_FIELD', targets: state.lastTargets });
  } else {
    send({ type: 'INCREMENTAL_UPDATE', targets: state.lastTargets });
  }

  state.forceFullOnNextCompute = false;
  state.dirtyTileCount = 0;
}

function scheduleFlowUpdate(forceFull: boolean = false) {
  if (!state.worker || !state.ready) return;

  if (forceFull) {
    state.forceFullOnNextCompute = true;
  }

  if (state.flowUpdateScheduled) return;

  const store = useGameStore.getState();
  const hz = store.simParams.flowUpdateHz;
  const minIntervalMs = 1000 / Math.max(1, Math.min(240, hz));
  const now = performance.now();
  const elapsed = now - state.lastFlowComputeTime;
  const waitMs = Math.max(0, minIntervalMs - elapsed);

  if (waitMs <= 1) {
    executeFlowCompute();
  } else {
    state.flowUpdateScheduled = true;
    state.flowUpdateTimer = window.setTimeout(executeFlowCompute, waitMs);
  }
}

function addDirtyTiles(count: number) {
  state.dirtyTileCount += count;
  scheduleFlowUpdate(false);
}

export function ensureEngine(): { worker: Worker | null; sabLayout: SharedBufferLayout | null } {
  if (state.worker && state.sabLayout) {
    return { worker: state.worker, sabLayout: state.sabLayout };
  }

  const sabLayout = createSharedBuffer();
  state.sabLayout = sabLayout;
  useGameStore.getState().setSabLayout(sabLayout);

  const worker = new Worker(new URL('../workers/pathfinding.worker.ts', import.meta.url), { type: 'module' });
  state.worker = worker;
  state.ready = false;

  worker.postMessage({ type: 'INIT', buffer: sabLayout.buffer });

  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    const store = useGameStore.getState();

    switch (msg.type) {
      case 'INIT_OK': {
        worker.postMessage({ type: 'PRECOMPUTE_JPS' });
        const initialParams = store.simParams;
        worker.postMessage({ type: 'SET_PARAMS', params: initialParams });

        const desired = state.pendingUnitCount ?? 10000;
        const units = createUnits(desired);
        state.units = units;
        store.setUnits(units);
        state.pendingUnitCount = null;

        const buildings: Building[] = [];
        const buildingCount = 40;
        for (let i = 0; i < buildingCount; i++) {
          const w = 4 + Math.floor(Math.random() * 12);
          const h = 4 + Math.floor(Math.random() * 12);
          const margin = 50;
          const x = margin + Math.floor(Math.random() * (MAP_SIZE - w - margin * 2));
          const y = margin + Math.floor(Math.random() * (MAP_SIZE - h - margin * 2));
          const r = Math.random();
          let type: 'base' | 'barracks' | 'wall';
          if (r < 0.1) type = 'base';
          else if (r < 0.4) type = 'barracks';
          else type = 'wall';
          buildings.push({ id: Date.now() + i, x, y, w, h, hp: 100, type });
        }
        state.buildings = buildings;
        store.setBuildings(buildings);

        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          for (let ty = b.y; ty < b.y + b.h; ty++) {
            for (let tx = b.x; tx < b.x + b.w; tx++) {
              worker.postMessage({ type: 'SET_OBSTACLE', x: tx, y: ty, isObstacle: true });
            }
          }
        }

        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          const cx = Math.floor(b.x + b.w / 2);
          const cy = Math.floor(b.y + b.h / 2);
          const radius = Math.max(b.w, b.h) + 8;
          worker.postMessage({ type: 'INVALIDATE_JPS', cx, cy, radius });
        }

        worker.postMessage({
          type: 'COMPUTE_FLOW_FIELD',
          targets: state.lastTargets,
        });

        store.setTargetPoint(state.lastTargets[0] ?? null);

        state.ready = true;
        notify();
        break;
      }
      case 'JPS_READY':
      case 'JPS_INVALIDATED': {
        store.setPerf({ jpsTime: msg.data.timeMs });
        break;
      }
      case 'FLOW_FIELD_READY':
      case 'INCREMENTAL_DONE': {
        store.setPerf({ flowTime: msg.data.timeMs });
        if (msg.data.stats) {
          currentFlowStats = msg.data.stats as FlowStats;
          store.setFlowStats(currentFlowStats);
        }
        break;
      }
      case 'PATH_RESULT': {
        store.setPerf({ pathTime: msg.data.timeMs });
        break;
      }
    }
  };

  return { worker, sabLayout };
}

export function addBuildingEngine(b: Omit<Building, 'id'>) {
  const newB: Building = { ...b, id: Date.now() + Math.floor(Math.random() * 1000) };
  state.buildings = [...state.buildings, newB];
  useGameStore.getState().setBuildings(state.buildings);

  let tileCount = 0;
  for (let ty = newB.y; ty < newB.y + newB.h; ty++) {
    for (let tx = newB.x; tx < newB.x + newB.w; tx++) {
      if (tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE) {
        send({ type: 'SET_OBSTACLE', x: tx, y: ty, isObstacle: true });
        tileCount++;
      }
    }
  }
  send({
    type: 'INVALIDATE_JPS',
    cx: newB.x + Math.floor(newB.w / 2),
    cy: newB.y + Math.floor(newB.h / 2),
    radius: Math.max(newB.w, newB.h) + 16,
  });
  addDirtyTiles(tileCount);
  return newB;
}

export function removeBuildingEngine(id: number) {
  const b = state.buildings.find((x) => x.id === id);
  if (!b) return;
  state.buildings = state.buildings.filter((x) => x.id !== id);
  useGameStore.getState().setBuildings(state.buildings);

  let tileCount = 0;
  for (let ty = b.y; ty < b.y + b.h; ty++) {
    for (let tx = b.x; tx < b.x + b.w; tx++) {
      if (tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE) {
        send({ type: 'SET_OBSTACLE', x: tx, y: ty, isObstacle: false });
        tileCount++;
      }
    }
  }
  send({
    type: 'INVALIDATE_JPS',
    cx: b.x + Math.floor(b.w / 2),
    cy: b.y + Math.floor(b.h / 2),
    radius: Math.max(b.w, b.h) + 16,
  });
  addDirtyTiles(tileCount);
}

export function getCurrentTargets() {
  return state.lastTargets;
}

export function setFlowTargets(targets: Array<{ x: number; y: number }>) {
  state.lastTargets = targets;
  useGameStore.getState().setTargetPoint(targets[0]);
  scheduleFlowUpdate(true);
}

export function resizeUnits(count: number) {
  if (!state.worker || !state.ready) {
    state.pendingUnitCount = count;
    if (!state.worker) ensureEngine();
    return;
  }
  const newUnits = createUnits(count);
  state.units = newUnits;
  useGameStore.getState().setUnits(newUnits);
  useGameStore.getState().clearSelection();
}
