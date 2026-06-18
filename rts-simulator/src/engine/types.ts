export type Point = { x: number; y: number };
export type Tile = number;
export type ToolMode = 'select' | 'build' | 'destroy' | 'move';

export type Unit = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  speed: number;
  health: number;
  maxHealth: number;
  team: number;
  radius: number;
  selected: boolean;
  type: 'infantry' | 'tank' | 'worker';
};

export type Building = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  type: 'base' | 'barracks' | 'wall';
};

export type Camera = {
  x: number;
  y: number;
  zoom: number;
};

export type PerfMetrics = {
  fps: number;
  frameTime: number;
  flowTime: number;
  pathTime: number;
  jpsTime: number;
  units: number;
};

export type GameState = {
  camera: Camera;
  toolMode: ToolMode;
  units: Unit[];
  buildings: Building[];
  perf: PerfMetrics;
  selectedUnits: Set<number>;
  targetPoint: Point | null;
  showFlowField: boolean;
  jpsEnabled: boolean;
};
