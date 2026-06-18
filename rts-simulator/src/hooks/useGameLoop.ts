import { useEffect, useRef } from 'react';
import useGameStore from '../store';
import { MapRenderer } from '../engine/canvas-renderer';
import { updateUnits } from '../engine/unit-system';
import type { SharedBufferLayout } from '../engine/shared-buffer';

export function useGameLoop(worker: Worker | null, sabLayout: SharedBufferLayout | null) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new MapRenderer(canvas);
    let animationId: number;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsAccum = 0;

    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - lastTime) / 1000);
      lastTime = t;

      const state = useGameStore.getState();

      if (sabLayout) {
        const obstacles = sabLayout.obstacles;
        const flowDirs = sabLayout.flowDirs;
        updateUnits(state.units, dt, flowDirs, obstacles);
      }

      renderer.render(state, sabLayout?.buffer ?? null);

      frameCount++;
      fpsAccum += dt;
      if (fpsAccum >= 0.5) {
        const fps = frameCount / fpsAccum;
        state.setPerf({ fps, frameTime: (fpsAccum * 1000) / frameCount });
        frameCount = 0;
        fpsAccum = 0;
      }

      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [worker, sabLayout]);

  return { canvasRef };
}
