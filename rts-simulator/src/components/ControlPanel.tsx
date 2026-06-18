import { Activity, Brain, Layers } from 'lucide-react';
import { useGameStore } from '../store';
import { cn } from '../lib/utils';
import { setSimParamsEngine } from '../engine/engine';

function SectionHeader({
  icon: Icon,
  title,
}: {
  icon: typeof Activity;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-3 pb-2 border-b border-white/10">
      <Icon className="w-4 h-4 text-amber-400" />
      <h3 className="text-sm font-semibold text-gray-200 tracking-wide">{title}</h3>
    </div>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white/5 rounded-lg px-3 py-2">
      <div className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</div>
      <div className="text-sm font-mono text-amber-300 mt-0.5">{value}</div>
    </div>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none group">
      <div
        className={cn(
          'w-4 h-4 rounded border flex items-center justify-center transition-colors',
          checked
            ? 'bg-amber-500 border-amber-400'
            : 'border-gray-600 group-hover:border-gray-500 bg-white/5'
        )}
      >
        {checked && (
          <svg viewBox="0 0 20 20" className="w-3 h-3 text-black fill-current">
            <path d="M7.629 14.571L4.1 11.043l-1.414 1.414 4.943 4.943L17.5 7.529l-1.414-1.414z" />
          </svg>
        )}
      </div>
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <span className="text-sm text-gray-300">{label}</span>
    </label>
  );
}

export default function ControlPanel() {
  const perf = useGameStore((s) => s.perf);
  const units = useGameStore((s) => s.units);
  const showFlowField = useGameStore((s) => s.showFlowField);
  const jpsEnabled = useGameStore((s) => s.jpsEnabled);
  const toggleShowFlowField = useGameStore((s) => s.toggleShowFlowField);
  const toggleJpsEnabled = useGameStore((s) => s.toggleJpsEnabled);
  const targetPoint = useGameStore((s) => s.targetPoint);
  const selectedUnits = useGameStore((s) => s.selectedUnits);
  const flowStats = useGameStore((s) => s.flowStats);
  const simParams = useGameStore((s) => s.simParams);

  const handleHzChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseInt(e.target.value, 10);
    setSimParamsEngine({ flowUpdateHz: v });
  };

  const handleThresholdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseInt(e.target.value, 10);
    setSimParamsEngine({ incrementalThreshold: v });
  };

  return (
    <div
      className={cn(
        'fixed top-20 right-4 w-72 z-50',
        'bg-black/60 backdrop-blur-md border border-white/10 rounded-xl p-4',
        'space-y-5'
      )}
    >
      <div>
        <SectionHeader icon={Activity} title="性能监控" />
        <div className="grid grid-cols-2 gap-2">
          <StatCell label="FPS" value={perf.fps.toFixed(0)} />
          <StatCell label="Units" value={units.length.toString()} />
          <StatCell label="Flow ms" value={perf.flowTime.toFixed(2)} />
          <StatCell label="Path ms" value={perf.pathTime.toFixed(2)} />
          <StatCell label="JPS ms" value={perf.jpsTime.toFixed(2)} />
        </div>
      </div>

      <div>
        <SectionHeader icon={Brain} title="算法控制" />
        <div className="space-y-3">
          <Checkbox
            checked={showFlowField}
            onChange={toggleShowFlowField}
            label="显示流场可视化"
          />
          <Checkbox
            checked={jpsEnabled}
            onChange={toggleJpsEnabled}
            label="JPS 预计算加速"
          />
          <div className="space-y-1 pt-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-400">流场更新频率</span>
              <span className="text-xs font-mono text-amber-300">{simParams.flowUpdateHz} Hz</span>
            </div>
            <input
              type="range"
              min="1"
              max="120"
              value={simParams.flowUpdateHz}
              onChange={handleHzChange}
              className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-400">增量更新阈值</span>
              <span className="text-xs font-mono text-amber-300">{simParams.incrementalThreshold}</span>
            </div>
            <input
              type="range"
              min="1"
              max="256"
              value={simParams.incrementalThreshold}
              onChange={handleThresholdChange}
              className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
          </div>
        </div>
      </div>

      <div>
        <SectionHeader icon={Layers} title="流场状态" />
        <div className="space-y-2 text-sm">
          {targetPoint ? (
            <div className="flex justify-between bg-white/5 rounded-lg px-3 py-2">
              <span className="text-gray-400">目标点</span>
              <span className="font-mono text-amber-300">
                ({targetPoint.x}, {targetPoint.y})
              </span>
            </div>
          ) : (
            <div className="text-gray-500 italic bg-white/5 rounded-lg px-3 py-2 text-center">
              未设置目标点
            </div>
          )}
          {flowStats ? (
            <>
              <div className="flex justify-between bg-white/5 rounded-lg px-3 py-2">
                <span className="text-gray-400">计算范围</span>
                <span className="font-mono text-amber-300 text-xs">
                  [{flowStats.bboxMinX},{flowStats.bboxMinY}] → [{flowStats.bboxMaxX},{flowStats.bboxMaxY}]
                </span>
              </div>
              <div className="flex justify-between bg-green-950/40 rounded-lg px-3 py-2">
                <span className="text-green-300">可达瓦片</span>
                <span className="font-mono text-green-300">
                  {flowStats.reachableCount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between bg-red-950/40 rounded-lg px-3 py-2">
                <span className="text-red-300">不可达瓦片</span>
                <span className="font-mono text-red-300">
                  {flowStats.unreachableCount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between bg-amber-950/40 rounded-lg px-3 py-2">
                <span className="text-amber-300">障碍瓦片</span>
                <span className="font-mono text-amber-300">
                  {flowStats.obstacleCount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between bg-white/5 rounded-lg px-3 py-2">
                <span className="text-gray-400">最近计算</span>
                <span className="font-mono text-cyan-300">
                  {flowStats.computeTimeMs.toFixed(2)} ms
                </span>
              </div>
            </>
          ) : (
            <div className="text-gray-500 italic bg-white/5 rounded-lg px-3 py-2 text-center">
              暂无流场统计
            </div>
          )}
          <div className="flex justify-between bg-white/5 rounded-lg px-3 py-2">
            <span className="text-gray-400">已选单位</span>
            <span className="font-mono text-amber-300">{selectedUnits.size}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
