import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGameStore } from '../store';
import { cn } from '../lib/utils';
import { resizeUnits, ensureEngine } from '../engine/engine';
import {
  Activity,
  Brain,
  Layers,
  Gauge,
  HardDrive,
  ArrowLeft,
  TrendingUp,
  Zap,
} from 'lucide-react';

const MAX_POINTS = 60;

type Series = {
  key: 'fps' | 'flow' | 'path' | 'jps';
  label: string;
  color: string;
  max: number;
  unit: string;
};

const SERIES: Series[] = [
  { key: 'fps', label: 'FPS', color: '#22c55e', max: 144, unit: '' },
  { key: 'flow', label: 'Flow ms', color: '#3b82f6', max: 50, unit: 'ms' },
  { key: 'path', label: 'Path ms', color: '#a855f7', max: 50, unit: 'ms' },
  { key: 'jps', label: 'JPS ms', color: '#f59e0b', max: 500, unit: 'ms' },
];

const TILE_COUNT = 4096 * 4096;
const SAB_BREAKDOWN = [
  { name: 'Obstacles', bytes: TILE_COUNT * 1, color: 'bg-red-500' },
  { name: 'Flow Dirs', bytes: TILE_COUNT * 1, color: 'bg-blue-500' },
  { name: 'Flow Costs', bytes: TILE_COUNT * 4, color: 'bg-green-500' },
  { name: 'JPS H', bytes: TILE_COUNT * 4, color: 'bg-amber-500' },
  { name: 'JPS V', bytes: TILE_COUNT * 4, color: 'bg-purple-500' },
];
const TOTAL_BYTES = SAB_BREAKDOWN.reduce((s, b) => s + b.bytes, 0);

function formatBytes(b: number): string {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + ' MB';
  return (b / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

function Slider({
  label,
  value,
  onChange,
  min,
  max,
  unit,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  unit?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className="text-sm text-gray-300">{label}</span>
        <span className="text-sm font-mono text-amber-300">
          {value}
          {unit || ''}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-amber-500"
      />
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer select-none group">
      <span className="text-sm text-gray-300">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-11 h-6 rounded-full transition-colors',
          checked ? 'bg-amber-500' : 'bg-white/10 group-hover:bg-white/20'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-transform',
            checked && 'translate-x-5'
          )}
        />
      </button>
    </label>
  );
}

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Activity;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'bg-black/40 backdrop-blur-md border border-white/10 rounded-xl p-5',
        'space-y-4'
      )}
    >
      <div className="flex items-center gap-2 pb-3 border-b border-white/10">
        <Icon className="w-5 h-5 text-amber-400" />
        <h2 className="text-lg font-semibold text-gray-100 tracking-wide">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export default function Console() {
  const perf = useGameStore((s) => s.perf);
  const showFlowField = useGameStore((s) => s.showFlowField);
  const jpsEnabled = useGameStore((s) => s.jpsEnabled);
  const toggleShowFlowField = useGameStore((s) => s.toggleShowFlowField);
  const toggleJpsEnabled = useGameStore((s) => s.toggleJpsEnabled);
  const units = useGameStore((s) => s.units);

  const [history, setHistory] = useState<Record<Series['key'], number[]>>({
    fps: [],
    flow: [],
    path: [],
    jps: [],
  });
  const [unitCount, setUnitCount] = useState(units.length > 0 ? units.length : 10000);
  const [flowUpdateHz, setFlowUpdateHz] = useState(60);
  const [incrementalThreshold, setIncrementalThreshold] = useState(32);
  const [separationStrength, setSeparationStrength] = useState(50);
  const [unitSpeed, setUnitSpeed] = useState(100);

  useEffect(() => {
    ensureEngine();
  }, []);

  useEffect(() => {
    if (units.length > 0 && units.length !== unitCount) {
      setUnitCount(units.length);
    }
  }, [units.length, unitCount]);

  const handleUnitCountChange = (v: number) => {
    setUnitCount(v);
    resizeUnits(v);
  };

  useEffect(() => {
    const id = setInterval(() => {
      setHistory((h) => {
        const next: Record<Series['key'], number[]> = {
          fps: [...h.fps, perf.fps].slice(-MAX_POINTS),
          flow: [...h.flow, perf.flowTime].slice(-MAX_POINTS),
          path: [...h.path, perf.pathTime].slice(-MAX_POINTS),
          jps: [...h.jps, perf.jpsTime].slice(-MAX_POINTS),
        };
        return next;
      });
    }, 500);
    return () => clearInterval(id);
  }, [perf]);

  const chartW = 700;
  const chartH = 220;
  const padL = 48;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const renderSeries = (s: Series) => {
    const data = history[s.key];
    if (data.length < 2) return null;
    const step = innerW / (MAX_POINTS - 1);
    const points = data.map((v, i) => {
      const x = padL + (MAX_POINTS - data.length + i) * step;
      const clamped = Math.max(0, Math.min(s.max, v));
      const y = padT + innerH - (clamped / s.max) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return (
      <g key={s.key}>
        <polyline
          fill="none"
          stroke={s.color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points.join(' ')}
        />
      </g>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f1a0f] via-[#152015] to-[#0a1410] text-gray-100">
      <div className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/simulator"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回模拟器</span>
          </Link>
          <h1
            className="text-3xl font-bold text-amber-400 tracking-widest"
            style={{ fontFamily: "'Rajdhani', sans-serif" }}
          >
            寻路算法控制台
          </h1>
          <div className="w-32" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card title="参数调节" icon={Gauge}>
              <div className="space-y-5">
                <Slider
                  label="单位数量"
                  value={unitCount}
                  onChange={handleUnitCountChange}
                  min={50}
                  max={10000}
                />
                <Slider
                  label="流场更新频率"
                  value={flowUpdateHz}
                  onChange={setFlowUpdateHz}
                  min={1}
                  max={120}
                  unit=" Hz"
                />
                <Slider
                  label="增量更新阈值"
                  value={incrementalThreshold}
                  onChange={setIncrementalThreshold}
                  min={1}
                  max={256}
                />
                <Slider
                  label="单位分离强度"
                  value={separationStrength}
                  onChange={setSeparationStrength}
                  min={0}
                  max={200}
                  unit="%"
                />
                <Slider
                  label="移动速度倍率"
                  value={unitSpeed}
                  onChange={setUnitSpeed}
                  min={25}
                  max={300}
                  unit="%"
                />
              </div>
            </Card>

            <Card title="算法开关" icon={Brain}>
              <div className="space-y-4">
                <Toggle
                  label="显示流场可视化"
                  checked={showFlowField}
                  onChange={toggleShowFlowField}
                />
                <Toggle
                  label="JPS 预计算加速"
                  checked={jpsEnabled}
                  onChange={toggleJpsEnabled}
                />
                <Toggle
                  label="增量流场更新"
                  checked={true}
                  onChange={() => {}}
                />
                <Toggle
                  label="八方向邻接移动"
                  checked={true}
                  onChange={() => {}}
                />
                <Toggle
                  label="对角线碰撞检测"
                  checked={true}
                  onChange={() => {}}
                />
              </div>
            </Card>

            <Card title="SharedBuffer 内存分布" icon={HardDrive}>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">总分配</span>
                  <span className="font-mono text-amber-300">
                    {formatBytes(TOTAL_BYTES)}
                  </span>
                </div>
                <div className="h-4 w-full rounded-full bg-white/5 overflow-hidden flex">
                  {SAB_BREAKDOWN.map((seg) => (
                    <div
                      key={seg.name}
                      className={seg.color}
                      style={{ width: `${(seg.bytes / TOTAL_BYTES) * 100}%` }}
                      title={`${seg.name}: ${formatBytes(seg.bytes)}`}
                    />
                  ))}
                </div>
                <div className="space-y-2 pt-2">
                  {SAB_BREAKDOWN.map((seg) => (
                    <div
                      key={seg.name}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <div className={cn('w-3 h-3 rounded', seg.color)} />
                        <span className="text-gray-300">{seg.name}</span>
                      </div>
                      <span className="font-mono text-gray-400">
                        {formatBytes(seg.bytes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="实时性能曲线" icon={TrendingUp}>
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3 text-xs">
                  {SERIES.map((s) => (
                    <div
                      key={s.key}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5"
                    >
                      <span
                        className="w-3 h-1 rounded-full"
                        style={{ background: s.color }}
                      />
                      <span className="text-gray-300">{s.label}</span>
                      <span className="font-mono" style={{ color: s.color }}>
                        {history[s.key].length > 0
                          ? history[s.key][history[s.key].length - 1].toFixed(1)
                          : '0'}
                        {s.unit}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full h-[220px]"
                  >
                    <defs>
                      <pattern
                        id="grid"
                        width={innerW / 10}
                        height={innerH / 4}
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d={`M ${innerW / 10} 0 L 0 0 0 ${innerH / 4}`}
                          fill="none"
                          stroke="rgba(255,255,255,0.05)"
                          strokeWidth="1"
                        />
                      </pattern>
                    </defs>
                    <rect
                      x={padL}
                      y={padT}
                      width={innerW}
                      height={innerH}
                      fill="url(#grid)"
                    />
                    <line
                      x1={padL}
                      y1={padT + innerH}
                      x2={padL + innerW}
                      y2={padT + innerH}
                      stroke="rgba(255,255,255,0.15)"
                      strokeWidth="1"
                    />
                    <line
                      x1={padL}
                      y1={padT}
                      x2={padL}
                      y2={padT + innerH}
                      stroke="rgba(255,255,255,0.15)"
                      strokeWidth="1"
                    />
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                      <text
                        key={t}
                        x={padL - 6}
                        y={padT + innerH - t * innerH + 4}
                        textAnchor="end"
                        className="fill-gray-500"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {Math.round(t * 100)}%
                      </text>
                    ))}
                    <text
                      x={padL}
                      y={chartH - 6}
                      className="fill-gray-500"
                      fontSize="10"
                    >
                      t-{MAX_POINTS / 2}s
                    </text>
                    <text
                      x={padL + innerW - 20}
                      y={chartH - 6}
                      className="fill-gray-500"
                      fontSize="10"
                    >
                      now
                    </text>
                    {SERIES.map(renderSeries)}
                  </svg>
                </div>
              </div>
            </Card>

            <Card title="运行状态指标" icon={Zap}>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'FPS', value: perf.fps.toFixed(0), color: 'text-green-400' },
                  {
                    label: '帧时间',
                    value: perf.frameTime.toFixed(1) + 'ms',
                    color: 'text-blue-400',
                  },
                  {
                    label: '流场计算',
                    value: perf.flowTime.toFixed(2) + 'ms',
                    color: 'text-cyan-400',
                  },
                  {
                    label: 'A* 寻路',
                    value: perf.pathTime.toFixed(2) + 'ms',
                    color: 'text-purple-400',
                  },
                  {
                    label: 'JPS 预处理',
                    value: perf.jpsTime.toFixed(2) + 'ms',
                    color: 'text-amber-400',
                  },
                  {
                    label: '活跃单位',
                    value: perf.units.toString(),
                    color: 'text-rose-400',
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="bg-white/5 rounded-lg px-4 py-3 space-y-1"
                  >
                    <div className="text-[10px] uppercase tracking-widest text-gray-500">
                      {m.label}
                    </div>
                    <div className={cn('text-xl font-mono font-semibold', m.color)}>
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="地图信息" icon={Layers}>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-white/5 rounded-lg px-4 py-3">
                  <div className="text-[10px] uppercase tracking-widest text-gray-500">
                    地图尺寸
                  </div>
                  <div className="text-lg font-mono text-gray-200 mt-0.5">
                    4096 × 4096
                  </div>
                </div>
                <div className="bg-white/5 rounded-lg px-4 py-3">
                  <div className="text-[10px] uppercase tracking-widest text-gray-500">
                    瓦片总数
                  </div>
                  <div className="text-lg font-mono text-gray-200 mt-0.5">
                    {(4096 * 4096).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white/5 rounded-lg px-4 py-3">
                  <div className="text-[10px] uppercase tracking-widest text-gray-500">
                    瓦片像素
                  </div>
                  <div className="text-lg font-mono text-gray-200 mt-0.5">8 px</div>
                </div>
                <div className="bg-white/5 rounded-lg px-4 py-3">
                  <div className="text-[10px] uppercase tracking-widest text-gray-500">
                    世界尺寸
                  </div>
                  <div className="text-lg font-mono text-gray-200 mt-0.5">32768 px</div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
