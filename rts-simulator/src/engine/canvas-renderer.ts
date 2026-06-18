import type { GameState } from './types';
import { idx } from './shared-buffer';

const MAP_SIZE = 4096;
const TILE_PX = 8;
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

export class MapRenderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  setSize(w: number, h: number): void {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  render(state: GameState, sab: SharedArrayBuffer | null): void {
    const ctx = this.ctx;
    const cam = state.camera;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    let obstacles: Uint8Array | null = null;
    let flowDirs: Int8Array | null = null;
    let flowCosts: Float32Array | null = null;

    if (sab) {
      obstacles = new Uint8Array(sab, 0, MAP_SIZE * MAP_SIZE);
      flowDirs = new Int8Array(sab, MAP_SIZE * MAP_SIZE, MAP_SIZE * MAP_SIZE);
      flowCosts = new Float32Array(sab, MAP_SIZE * MAP_SIZE * 2, MAP_SIZE * MAP_SIZE);
    }

    ctx.fillStyle = '#1a2e1a';
    ctx.fillRect(0, 0, cw, ch);

    const viewW = cw / cam.zoom / TILE_PX;
    const viewH = ch / cam.zoom / TILE_PX;

    let tileX0 = Math.floor(cam.x - viewW / 2);
    let tileX1 = Math.ceil(cam.x + viewW / 2);
    let tileY0 = Math.floor(cam.y - viewH / 2);
    let tileY1 = Math.ceil(cam.y + viewH / 2);

    tileX0 = Math.max(0, Math.min(MAP_SIZE - 1, tileX0));
    tileX1 = Math.max(0, Math.min(MAP_SIZE - 1, tileX1));
    tileY0 = Math.max(0, Math.min(MAP_SIZE - 1, tileY0));
    tileY1 = Math.max(0, Math.min(MAP_SIZE - 1, tileY1));

    const tileSize = TILE_PX * cam.zoom;
    const offsetX = cw / 2 - cam.x * tileSize;
    const offsetY = ch / 2 - cam.y * tileSize;

    for (let ty = tileY0; ty <= tileY1; ty++) {
      for (let tx = tileX0; tx <= tileX1; tx++) {
        const screenX = tx * tileSize + offsetX;
        const screenY = ty * tileSize + offsetY;
        const isObs = obstacles ? obstacles[idx(tx, ty)] : 0;
        let base: string;
        if (isObs) {
          base = '#3d2817';
        } else {
          base = (tx + ty) % 2 ? '#223822' : '#1e321e';
        }
        ctx.fillStyle = base;
        ctx.fillRect(screenX, screenY, tileSize + 1, tileSize + 1);
      }
    }

    if (state.showFlowField && sab && flowDirs && flowCosts) {
      let maxCost = 0;
      for (let ty = tileY0; ty <= tileY1; ty += 8) {
        for (let tx = tileX0; tx <= tileX1; tx += 8) {
          const c = flowCosts[idx(tx, ty)];
          if (c < 1e30 && c > maxCost) maxCost = c;
        }
      }
      if (maxCost === 0) maxCost = 1;

      ctx.lineWidth = 1;
      for (let ty = tileY0; ty <= tileY1; ty += 8) {
        for (let tx = tileX0; tx <= tileX1; tx += 8) {
          const isObs = obstacles ? obstacles[idx(tx, ty)] : 0;
          const cx = tx * tileSize + offsetX + tileSize * 4;
          const cy = ty * tileSize + offsetY + tileSize * 4;
          const rectSize = tileSize * 8;

          if (isObs) {
            continue;
          }

          const dir = flowDirs[idx(tx, ty)];
          const cost = flowCosts[idx(tx, ty)];
          const unreachable = dir < 0 || dir > 7 || cost >= 1e30;

          if (unreachable) {
            ctx.fillStyle = 'rgba(120, 40, 40, 0.35)';
            ctx.fillRect(cx - rectSize / 2, cy - rectSize / 2, rectSize, rectSize);
            continue;
          }

          const t = Math.min(1, cost / maxCost);
          const r = Math.floor(0 + t * 255);
          const g = Math.floor(255 - t * 255);
          const b = 255;
          ctx.fillStyle = `rgba(${r},${g},${b},0.15)`;
          ctx.fillRect(cx - rectSize / 2, cy - rectSize / 2, rectSize, rectSize);

          ctx.strokeStyle = `rgb(${r},${g},${b})`;
          const len = Math.min(rectSize * 0.4, 6);
          const ex = cx + DX[dir] * len;
          const ey = cy + DY[dir] * len;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
    }

    if (state.targetPoint) {
      const tp = state.targetPoint;
      const sxc = tp.x * tileSize + offsetX + tileSize / 2;
      const syc = tp.y * tileSize + offsetY + tileSize / 2;
      const radius = Math.max(10, tileSize * 3);
      const gradient = ctx.createRadialGradient(sxc, syc, 0, sxc, syc, radius * 2);
      gradient.addColorStop(0, 'rgba(251, 191, 36, 0.9)');
      gradient.addColorStop(0.4, 'rgba(251, 191, 36, 0.4)');
      gradient.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(sxc, syc, radius * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sxc, syc, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(sxc, syc, Math.max(3, tileSize * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#4a2c17';
    ctx.strokeStyle = '#6b3e22';
    for (let i = 0; i < state.buildings.length; i++) {
      const b = state.buildings[i];
      const sx0 = b.x * tileSize + offsetX;
      const sy0 = b.y * tileSize + offsetY;
      const sw = b.w * tileSize;
      const sh = b.h * tileSize;
      ctx.fillRect(sx0, sy0, sw, sh);
      ctx.strokeRect(sx0, sy0, sw, sh);
    }

    const sortedUnits = state.units.slice().sort((a, b) => a.y - b.y);
    for (let i = 0; i < sortedUnits.length; i++) {
      const u = sortedUnits[i];
      const sxc = u.x * tileSize + offsetX;
      const syc = u.y * tileSize + offsetY;
      const size = u.radius * TILE_PX * cam.zoom * 2;
      const half = size / 2;

      let color: string;
      if (u.team === 0) color = '#2563eb';
      else color = '#dc2626';

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sxc, syc, half, 0, Math.PI * 2);
      ctx.fill();

      let borderColor: string | null = null;
      if (u.type === 'tank') borderColor = '#fde047';
      else if (u.type === 'worker') borderColor = '#22c55e';
      if (borderColor) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sxc, syc, half, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (u.selected) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sxc, syc, half + 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      const barW = size;
      const barH = Math.max(2, size * 0.15);
      const barX = sxc - half;
      const barY = syc - half - barH - 2;
      ctx.fillStyle = '#000000';
      ctx.fillRect(barX, barY, barW, barH);
      const hpRatio = Math.max(0, u.health / u.maxHealth);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(barX, barY, barW * hpRatio, barH);
    }

    const hudLines: string[] = [
      `FPS: ${state.perf.fps.toFixed(0)}`,
      `Units: ${state.units.length}`,
      `Flow: ${state.perf.flowTime.toFixed(2)}ms`,
      `Path: ${state.perf.pathTime.toFixed(2)}ms`,
      `JPS: ${state.perf.jpsTime.toFixed(2)}ms`,
    ];

    ctx.font = '12px "Source Code Pro", monospace';
    ctx.textBaseline = 'top';
    const lineH = 16;
    const padX = 8;
    const padY = 6;
    const panelW = 140;
    const panelH = hudLines.length * lineH + padY * 2;
    const panelX = cw - panelW - 10;
    const panelY = 10;

    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < hudLines.length; i++) {
      ctx.fillText(hudLines[i], panelX + padX, panelY + padY + i * lineH);
    }

    const mmSize = 180;
    const mmX = 10;
    const mmY = 10;
    const scale = mmSize / MAP_SIZE;

    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(mmX, mmY, mmSize, mmSize);

    if (obstacles) {
      const step = 8;
      const stepScale = scale * step;
      for (let y = 0; y < MAP_SIZE; y += step) {
        for (let x = 0; x < MAP_SIZE; x += step) {
          if (obstacles[idx(x, y)] !== 0) {
            ctx.fillStyle = '#5a3520';
            ctx.fillRect(mmX + x * scale, mmY + y * scale, stepScale + 0.5, stepScale + 0.5);
          }
        }
      }
    }

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    const camViewW = (cw / cam.zoom / TILE_PX) * scale;
    const camViewH = (ch / cam.zoom / TILE_PX) * scale;
    const camRectX = mmX + cam.x * scale - camViewW / 2;
    const camRectY = mmY + cam.y * scale - camViewH / 2;
    ctx.strokeRect(camRectX, camRectY, camViewW, camViewH);
  }
}
