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

export type FlowStats = {
  targetX: number;
  targetY: number;
  bboxMinX: number;
  bboxMinY: number;
  bboxMaxX: number;
  bboxMaxY: number;
  reachableCount: number;
  unreachableCount: number;
  obstacleCount: number;
  computeTimeMs: number;
  lastUpdated: number;
};

export type SimParams = {
  flowUpdateHz: number;
  incrementalThreshold: number;
  separationStrength: number;
  speedMultiplier: number;
};

export type StressTestReport = {
  running: boolean;
  unitCount: number;
  peakFps: number;
  avgFps: number;
  peakFlowMs: number;
  avgFlowMs: number;
  samples: number;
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
  flowStats: FlowStats | null;
  simParams: SimParams;
  stressReport: StressTestReport;
};
