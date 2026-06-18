import { useRef, useEffect } from 'react';
import useGameStore from '../store';
import { createSharedBuffer } from '../engine/shared-buffer';
import type { SharedBufferLayout } from '../engine/shared-buffer';
import { createUnits } from '../engine/unit-system';
import type { Building } from '../engine/types';

const MAP_SIZE = 4096;

export function usePathfindingWorker() {
  const workerRef = useRef<Worker | null>(null);
  const sabLayoutRef = useRef<SharedBufferLayout | null>(null);

  useEffect(() => {
    const sabLayout = createSharedBuffer();
    sabLayoutRef.current = sabLayout;
    useGameStore.getState().setSabLayout(sabLayout);

    const worker = new Worker(new URL('../workers/pathfinding.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.postMessage({ type: 'INIT', buffer: sabLayout.buffer });

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      const state = useGameStore.getState();

      switch (msg.type) {
        case 'INIT_OK': {
          state.setWorkerReady(true);
          worker.postMessage({ type: 'PRECOMPUTE_JPS' });

          const units = createUnits(10000);
          state.setUnits(units);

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
            buildings.push({ id: i, x, y, w, h, hp: 100, type });
          }
          state.setBuildings(buildings);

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
            targets: [{ x: Math.floor(MAP_SIZE / 2), y: Math.floor(MAP_SIZE / 2) }],
          });
          break;
        }
        case 'JPS_READY': {
          state.setPerf({ jpsTime: msg.data.timeMs });
          break;
        }
        case 'JPS_INVALIDATED': {
          state.setPerf({ jpsTime: msg.data.timeMs });
          break;
        }
        case 'FLOW_FIELD_READY': {
          state.setPerf({ flowTime: msg.data.timeMs });
          break;
        }
        case 'INCREMENTAL_DONE': {
          state.setPerf({ flowTime: msg.data.timeMs });
          break;
        }
        case 'PATH_RESULT': {
          state.setPerf({ pathTime: msg.data.timeMs });
          break;
        }
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
      sabLayoutRef.current = null;
    };
  }, []);

  return { worker: workerRef.current, sabLayout: sabLayoutRef.current };
}
