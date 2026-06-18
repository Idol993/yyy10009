import type { Unit } from './types';
import { idx } from './shared-buffer';

const MAP_SIZE = 4096;
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

export function createUnits(count: number): Unit[] {
  const units: Unit[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.random();
    let type: 'infantry' | 'tank' | 'worker';
    let health: number;
    if (r < 0.05) {
      type = 'tank';
      health = 300;
    } else if (r < 0.15) {
      type = 'worker';
      health = 60;
    } else {
      type = 'infantry';
      health = 100;
    }
    const team = i < count / 2 ? 0 : 1;
    const margin = 100;
    const x = team === 0 ? margin + Math.random() * (MAP_SIZE / 2 - margin * 2) : MAP_SIZE / 2 + margin + Math.random() * (MAP_SIZE / 2 - margin * 2);
    const y = margin + Math.random() * (MAP_SIZE - margin * 2);
    units.push({
      id: i,
      x,
      y,
      vx: 0,
      vy: 0,
      targetX: x,
      targetY: y,
      speed: 1.5 + Math.random() * 1.5,
      health,
      maxHealth: health,
      team,
      radius: 0.4,
      selected: false,
      type,
    });
  }
  return units;
}

export function updateUnits(
  units: Unit[],
  dt: number,
  flowDirs: Int8Array,
  obstacles: Uint8Array,
  params?: { separationStrength?: number; speedMultiplier?: number }
): void {
  const cellSize = 2.0;
  const cols = Math.ceil(MAP_SIZE / cellSize);
  const rows = Math.ceil(MAP_SIZE / cellSize);
  const grid: number[][] = [];
  const totalCells = cols * rows;
  for (let c = 0; c < totalCells; c++) grid[c] = [];

  const separationMul = (params?.separationStrength ?? 50) / 50;
  const speedMul = (params?.speedMultiplier ?? 100) / 100;

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const col = Math.min(cols - 1, Math.max(0, Math.floor(u.x / cellSize)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(u.y / cellSize)));
    grid[row * cols + col].push(i);
  }

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const tx = Math.floor(u.x);
    const ty = Math.floor(u.y);
    if (tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE) {
      const dir = flowDirs[idx(tx, ty)];
      if (dir >= 0 && dir <= 7) {
        const desiredVx = DX[dir] * u.speed * speedMul;
        const desiredVy = DY[dir] * u.speed * speedMul;
        const k = Math.min(1, dt * 8);
        u.vx += (desiredVx - u.vx) * k;
        u.vy += (desiredVy - u.vy) * k;
      }
    }

    const newX = u.x + u.vx * dt;
    const newY = u.y + u.vy * dt;

    const clampedX = Math.max(0.5, Math.min(MAP_SIZE - 0.5, newX));
    const clampedY = Math.max(0.5, Math.min(MAP_SIZE - 0.5, newY));

    const txi = Math.floor(clampedX);
    const tyi = Math.floor(clampedY);
    const isObstacle = txi >= 0 && txi < MAP_SIZE && tyi >= 0 && tyi < MAP_SIZE && obstacles[idx(txi, tyi)] !== 0;

    if (isObstacle) {
      const tryX = u.x + u.vx * dt;
      const tryY = u.y;
      const txx = Math.floor(tryX);
      const txy = Math.floor(tryY);
      const xBlocked = txx >= 0 && txx < MAP_SIZE && txy >= 0 && txy < MAP_SIZE && obstacles[idx(txx, txy)] !== 0;
      if (!xBlocked) {
        u.x = Math.max(0.5, Math.min(MAP_SIZE - 0.5, tryX));
      } else {
        const tryY2 = u.y + u.vy * dt;
        const tyy = Math.floor(tryY2);
        const tyx = Math.floor(u.x);
        const yBlocked = tyx >= 0 && tyx < MAP_SIZE && tyy >= 0 && tyy < MAP_SIZE && obstacles[idx(tyx, tyy)] !== 0;
        if (!yBlocked) {
          u.y = Math.max(0.5, Math.min(MAP_SIZE - 0.5, tryY2));
        }
      }
    } else {
      u.x = clampedX;
      u.y = clampedY;
    }

    const col = Math.min(cols - 1, Math.max(0, Math.floor(u.x / cellSize)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(u.y / cellSize)));
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const cell = grid[nr * cols + nc];
        for (let j = 0; j < cell.length; j++) {
          const oi = cell[j];
          if (oi === i) continue;
          const o = units[oi];
          const dx = u.x - o.x;
          const dy = u.y - o.y;
          const distSq = dx * dx + dy * dy;
          const minDist = u.radius * 2.5;
          const minDistSq = minDist * minDist;
          if (distSq < minDistSq && distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = (minDist - dist) / dist * 0.5 * separationMul;
            u.x += dx * overlap;
            u.y += dy * overlap;
            o.x -= dx * overlap;
            o.y -= dy * overlap;
          }
        }
      }
    }

    u.x = Math.max(0.5, Math.min(MAP_SIZE - 0.5, u.x));
    u.y = Math.max(0.5, Math.min(MAP_SIZE - 0.5, u.y));
  }
}

export function selectUnitsInRect(units: Unit[], rect: { x0: number; y0: number; x1: number; y1: number }): number[] {
  const result: number[] = [];
  const x0 = Math.min(rect.x0, rect.x1);
  const x1 = Math.max(rect.x0, rect.x1);
  const y0 = Math.min(rect.y0, rect.y1);
  const y1 = Math.max(rect.y0, rect.y1);
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.x >= x0 && u.x <= x1 && u.y >= y0 && u.y <= y1) {
      result.push(u.id);
    }
  }
  return result;
}
