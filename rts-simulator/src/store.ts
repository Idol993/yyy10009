import { create } from 'zustand';
import type {
  GameState,
  Unit,
  Building,
  Camera,
  ToolMode,
  Point,
  PerfMetrics,
  FlowStats,
  SimParams,
  StressTestReport,
} from './engine/types';
import type { SharedBufferLayout } from './engine/shared-buffer';
import { createUnits, selectUnitsInRect as selectInRect } from './engine/unit-system';

type StoreState = GameState & {
  sabLayout: SharedBufferLayout | null;
  workerReady: boolean;
  setCamera: (partial: Partial<Camera>) => void;
  setToolMode: (mode: ToolMode) => void;
  setUnits: (units: Unit[]) => void;
  setBuildings: (buildings: Building[]) => void;
  setPerf: (partial: Partial<PerfMetrics>) => void;
  setFlowStats: (stats: FlowStats) => void;
  setSimParams: (partial: Partial<SimParams>) => void;
  setStressReport: (partial: Partial<StressTestReport>) => void;
  addBuilding: (b: Omit<Building, 'id'>) => void;
  removeBuilding: (id: number) => void;
  findBuildingAt: (x: number, y: number) => Building | undefined;
  toggleSelectUnit: (id: number) => void;
  selectUnitsInIds: (ids: number[]) => void;
  selectUnitsInRect: (rect: { x0: number; y0: number; x1: number; y1: number }) => void;
  clearSelection: () => void;
  setTargetPoint: (p: Point | null) => void;
  toggleShowFlowField: () => void;
  toggleJpsEnabled: () => void;
  setSabLayout: (layout: SharedBufferLayout | null) => void;
  setWorkerReady: (v: boolean) => void;
  updateUnits: (updater: (units: Unit[]) => void) => void;
};

const initialUnits = createUnits(400);
initialUnits.forEach((u) => (u.selected = false));

const defaultSimParams: SimParams = {
  flowUpdateHz: 60,
  incrementalThreshold: 32,
  separationStrength: 50,
  speedMultiplier: 100,
};

const defaultStressReport: StressTestReport = {
  running: false,
  unitCount: 0,
  peakFps: 0,
  avgFps: 0,
  peakFlowMs: 0,
  avgFlowMs: 0,
  samples: 0,
};

const useGameStore = create<StoreState>((set, get) => ({
  camera: { x: 2048, y: 2048, zoom: 1.0 },
  toolMode: 'select' as ToolMode,
  units: initialUnits,
  buildings: [] as Building[],
  perf: { fps: 0, frameTime: 0, flowTime: 0, pathTime: 0, jpsTime: 0, units: 0 },
  selectedUnits: new Set<number>(),
  targetPoint: null as Point | null,
  showFlowField: false,
  jpsEnabled: true,
  flowStats: null as FlowStats | null,
  simParams: { ...defaultSimParams },
  stressReport: { ...defaultStressReport },
  sabLayout: null as SharedBufferLayout | null,
  workerReady: false,

  setCamera: (partial) => set((state) => ({ camera: { ...state.camera, ...partial } })),
  setToolMode: (mode) => set({ toolMode: mode }),
  setUnits: (units) => set({ units }),
  setBuildings: (buildings) => set({ buildings }),
  setPerf: (partial) => set((state) => ({ perf: { ...state.perf, ...partial } })),
  setFlowStats: (stats) => set({ flowStats: stats }),
  setSimParams: (partial) => set((state) => ({ simParams: { ...state.simParams, ...partial } })),
  setStressReport: (partial) => set((state) => ({ stressReport: { ...state.stressReport, ...partial } })),
  addBuilding: (b) =>
    set((state) => ({
      buildings: [
        ...state.buildings,
        { ...b, id: Date.now() + Math.floor(Math.random() * 1000) },
      ],
    })),
  removeBuilding: (id) => set((state) => ({ buildings: state.buildings.filter((b) => b.id !== id) })),
  findBuildingAt: (x, y) => {
    const { buildings } = get();
    return buildings.find(
      (b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h
    );
  },
  toggleSelectUnit: (id) =>
    set((state) => {
      const next = new Set(state.selectedUnits);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      const units = get().units.map((u) => ({ ...u, selected: next.has(u.id) }));
      return { selectedUnits: next, units };
    }),
  selectUnitsInIds: (ids) =>
    set(() => {
      const next = new Set<number>();
      for (let i = 0; i < ids.length; i++) next.add(ids[i]);
      const units = get().units.map((u) => ({ ...u, selected: next.has(u.id) }));
      return { selectedUnits: next, units };
    }),
  selectUnitsInRect: (rect) => {
    const { units } = get();
    const ids = selectInRect(units, rect);
    const next = new Set<number>(ids);
    const updated = units.map((u) => ({ ...u, selected: next.has(u.id) }));
    set({ selectedUnits: next, units: updated });
  },
  clearSelection: () =>
    set(() => {
      const units = get().units.map((u) => ({ ...u, selected: false }));
      return { selectedUnits: new Set<number>(), units };
    }),
  setTargetPoint: (p) => set({ targetPoint: p }),
  toggleShowFlowField: () => set((state) => ({ showFlowField: !state.showFlowField })),
  toggleJpsEnabled: () => set((state) => ({ jpsEnabled: !state.jpsEnabled })),
  setSabLayout: (layout) => set({ sabLayout: layout }),
  setWorkerReady: (v) => set({ workerReady: v }),
  updateUnits: (updater) => {
    const { units } = get();
    updater(units);
    set({ units: [...units] });
  },
}));

export { useGameStore };
export default useGameStore;
