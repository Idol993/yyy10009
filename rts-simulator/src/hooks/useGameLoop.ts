import { useEffect, useRef } from 'react';
import useGameStore from '../store';
import { MapRenderer } from '../engine/canvas-renderer';
import { updateUnits } from '../engine/unit-system';
import {
  ensureEngine,
  getEngineSabLayout,
  getEngineUnits,
} from '../engine/engine';

export function useGameLoop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    ensureEngine();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new MapRenderer(canvas);
    let animationId: number;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsAccum = 0;

    const resize = () => {
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - lastTime) / 1000);
      lastTime = t;

      const sabLayout = getEngineSabLayout();
      const units = getEngineUnits();
      const state = useGameStore.getState();
      const simParams = state.simParams;

      if (sabLayout && units.length > 0) {
        const obstacles = sabLayout.obstacles;
        const flowDirs = sabLayout.flowDirs;
        updateUnits(units, dt, flowDirs, obstacles, {
          separationStrength: simParams.separationStrength,
          speedMultiplier: simParams.speedMultiplier,
        });
      }

      renderer.render({ ...state, units }, sabLayout?.buffer ?? null);

      frameCount++;
      fpsAccum += dt;
      if (fpsAccum >= 0.3) {
        const fps = frameCount / fpsAccum;
        state.setPerf({ fps, frameTime: (fpsAccum * 1000) / frameCount, units: units.length });
        frameCount = 0;
        fpsAccum = 0;
      }

      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return { canvasRef };
}
