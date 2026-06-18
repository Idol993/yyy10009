import { useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { usePathfindingWorker } from '../hooks/usePathfindingWorker';
import { useGameLoop } from '../hooks/useGameLoop';
import ToolBar from '../components/ToolBar';
import ControlPanel from '../components/ControlPanel';
import SelectionHUD from '../components/SelectionHUD';
import { useGameStore } from '../store';

const MAP_SIZE = 4096;
const TILE_PX = 8;

type DragState =
  | { type: 'none' }
  | { type: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | {
      type: 'select';
      startScreenX: number;
      startScreenY: number;
      curScreenX: number;
      curScreenY: number;
    }
  | { type: 'build' }
  | { type: 'destroy' }
  | { type: 'move' };

export default function Simulator() {
  const { worker, sabLayout } = usePathfindingWorker();
  const { canvasRef } = useGameLoop(worker, sabLayout);

  const dragRef = useRef<DragState>({ type: 'none' });
  const workerRef = useRef<Worker | null>(worker);
  workerRef.current = worker;

  const setCamera = useGameStore((s) => s.setCamera);
  const selectUnitsInRect = useGameStore((s) => s.selectUnitsInRect);
  const addBuilding = useGameStore((s) => s.addBuilding);
  const removeBuilding = useGameStore((s) => s.removeBuilding);
  const findBuildingAt = useGameStore((s) => s.findBuildingAt);
  const setTargetPoint = useGameStore((s) => s.setTargetPoint);

  const send = useCallback((msg: unknown) => {
    if (workerRef.current) workerRef.current.postMessage(msg);
  }, []);

  const screenToTile = useCallback(
    (screenX: number, screenY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const cw = canvas.width;
      const ch = canvas.height;
      const cam = useGameStore.getState().camera;
      const tileSize = TILE_PX * cam.zoom;
      const offsetX = cw / 2 - cam.x * tileSize;
      const offsetY = ch / 2 - cam.y * tileSize;
      const tx = (screenX - offsetX) / tileSize;
      const ty = (screenY - offsetY) / tileSize;
      return { x: tx, y: ty };
    },
    [canvasRef]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getMousePos = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onMouseDown = (e: MouseEvent) => {
      const { x: sx, y: sy } = getMousePos(e);
      const mode = useGameStore.getState().toolMode;
      const cam = useGameStore.getState().camera;

      if (e.button === 1 || e.button === 2) {
        e.preventDefault();
        dragRef.current = {
          type: 'pan',
          startX: sx,
          startY: sy,
          camX: cam.x,
          camY: cam.y,
        };
        return;
      }

      if (e.button === 0) {
        const tile = screenToTile(sx, sy);
        switch (mode) {
          case 'select':
            dragRef.current = {
              type: 'select',
              startScreenX: sx,
              startScreenY: sy,
              curScreenX: sx,
              curScreenY: sy,
            };
            break;
          case 'build': {
            const tx = Math.floor(tile.x);
            const ty = Math.floor(tile.y);
            const w = 4;
            const h = 4;
            addBuilding({ x: tx, y: ty, w, h, hp: 500, type: 'wall' });
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) {
                const btx = Math.max(0, Math.min(MAP_SIZE - 1, tx + dx));
                const bty = Math.max(0, Math.min(MAP_SIZE - 1, ty + dy));
                send({ type: 'SET_OBSTACLE', x: btx, y: bty, isObstacle: true });
              }
            }
            send({ type: 'INVALIDATE_JPS', cx: tx + w / 2, cy: ty + h / 2, radius: Math.max(w, h) + 8 });
            send({ type: 'INCREMENTAL_UPDATE' });
            dragRef.current = { type: 'build' };
            break;
          }
          case 'destroy': {
            const tx = Math.floor(tile.x);
            const ty = Math.floor(tile.y);
            const b = findBuildingAt(tx, ty);
            if (b) {
              for (let dy = 0; dy < b.h; dy++) {
                for (let dx = 0; dx < b.w; dx++) {
                  const btx = b.x + dx;
                  const bty = b.y + dy;
                  if (btx >= 0 && btx < MAP_SIZE && bty >= 0 && bty < MAP_SIZE) {
                    send({ type: 'SET_OBSTACLE', x: btx, y: bty, isObstacle: false });
                  }
                }
              }
              send({
                type: 'INVALIDATE_JPS',
                cx: b.x + b.w / 2,
                cy: b.y + b.h / 2,
                radius: Math.max(b.w, b.h) + 8,
              });
              send({ type: 'INCREMENTAL_UPDATE' });
              removeBuilding(b.id);
            }
            dragRef.current = { type: 'destroy' };
            break;
          }
          case 'move': {
            const tx = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(tile.x)));
            const ty = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(tile.y)));
            setTargetPoint({ x: tx, y: ty });
            send({ type: 'COMPUTE_FLOW_FIELD', targets: [{ x: tx, y: ty }] });
            dragRef.current = { type: 'move' };
            break;
          }
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const { x: sx, y: sy } = getMousePos(e);
      const drag = dragRef.current;
      if (drag.type === 'pan') {
        const tileSize = TILE_PX * useGameStore.getState().camera.zoom;
        const dx = (sx - drag.startX) / tileSize;
        const dy = (sy - drag.startY) / tileSize;
        setCamera({
          x: Math.max(0, Math.min(MAP_SIZE - 1, drag.camX - dx)),
          y: Math.max(0, Math.min(MAP_SIZE - 1, drag.camY - dy)),
        });
      } else if (drag.type === 'select') {
        drag.curScreenX = sx;
        drag.curScreenY = sy;
      }
    };

    const onMouseUp = () => {
      const drag = dragRef.current;
      if (drag.type === 'select') {
        const t0 = screenToTile(drag.startScreenX, drag.startScreenY);
        const t1 = screenToTile(drag.curScreenX, drag.curScreenY);
        selectUnitsInRect({
          x0: Math.min(t0.x, t1.x),
          y0: Math.min(t0.y, t1.y),
          x1: Math.max(t0.x, t1.x),
          y1: Math.max(t0.y, t1.y),
        });
      }
      dragRef.current = { type: 'none' };
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.sign(e.deltaY) < 0 ? 1.1 : 1 / 1.1;
      const cam = useGameStore.getState().camera;
      const newZoom = Math.max(0.25, Math.min(4.0, cam.zoom * factor));
      setCamera({ zoom: newZoom });
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [canvasRef, screenToTile, setCamera, selectUnitsInRect, addBuilding, removeBuilding, findBuildingAt, setTargetPoint, send]);

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#1a2e1a]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: 'none' }}
      />

      <div
        className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-2 rounded-full flex gap-4 items-center bg-black/50 backdrop-blur-md border border-white/10"
      >
        <span
          className="text-2xl font-bold text-amber-400 tracking-widest"
          style={{ fontFamily: "'Rajdhani', sans-serif" }}
        >
          RTS 寻路模拟器
        </span>
        <div className="w-px h-5 bg-white/20" />
        <Link
          to="/console"
          className="px-3 py-1 text-xs rounded-full bg-amber-900/40 border border-amber-500/30 text-amber-300 hover:bg-amber-800/50 transition-colors"
        >
          控制台 →
        </Link>
      </div>

      <ToolBar />
      <SelectionHUD />
      <ControlPanel />
    </div>
  );
}
