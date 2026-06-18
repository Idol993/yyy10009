import { Link } from 'react-router-dom';
import { Layers, Cpu, Wind, Route, Play } from 'lucide-react';

export default function Home() {
  return (
    <div className="h-screen w-screen bg-[#0f1a0f] relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-30"
        style={{
          background:
            'radial-gradient(ellipse at 30% 20%, rgba(34, 56, 34, 0.8) 0%, transparent 50%), radial-gradient(ellipse at 70% 80%, rgba(26, 46, 26, 0.8) 0%, transparent 50%), radial-gradient(ellipse at 50% 50%, rgba(245, 158, 11, 0.08) 0%, transparent 60%)',
        }}
      />
      <svg className="absolute inset-0 w-full h-full opacity-[0.04]">
        <filter id="noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#noise)" />
      </svg>

      <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-6">
        <div className="mb-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/10 bg-white/5 text-xs uppercase tracking-[0.2em] text-gray-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Pathfinding Engine v0.1
          </div>
        </div>

        <h1
          className="font-bold text-amber-400 text-center mb-4 leading-none"
          style={{
            fontSize: '72px',
            fontFamily: "'Rajdhani', 'Segoe UI', sans-serif",
            textShadow:
              '0 0 40px rgba(245, 158, 11, 0.35), 0 4px 24px rgba(0, 0, 0, 0.6)',
            letterSpacing: '-0.02em',
          }}
        >
          RTS 寻路引擎
        </h1>

        <p
          className="text-center mb-14 text-gray-500"
          style={{
            fontSize: '28px',
            fontFamily: "'Rajdhani', 'Segoe UI', sans-serif",
            fontWeight: 500,
            letterSpacing: '0.01em',
          }}
        >
          4096² 瓦片 · 10,000 单位 · 亚毫秒级路径重规划
        </p>

        <div className="grid grid-cols-4 gap-4 max-w-5xl w-full mb-14">
          <div className="glass rounded-xl p-5 flex flex-col items-start gap-3 hover:border-amber-400/30 transition-all duration-300">
            <div className="w-10 h-10 rounded-lg bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400">
              <Layers size={20} strokeWidth={2} />
            </div>
            <div className="text-white font-semibold text-base">SharedArrayBuffer</div>
            <div className="text-gray-500 text-sm leading-relaxed">
              零拷贝瓦片网格共享 · 多 Worker 同步读写
            </div>
          </div>

          <div className="glass rounded-xl p-5 flex flex-col items-start gap-3 hover:border-amber-400/30 transition-all duration-300">
            <div className="w-10 h-10 rounded-lg bg-blue-400/10 border border-blue-400/20 flex items-center justify-center text-blue-400">
              <Cpu size={20} strokeWidth={2} />
            </div>
            <div className="text-white font-semibold text-base">Web Worker</div>
            <div className="text-gray-500 text-sm leading-relaxed">
              虚拟线程并行寻路 · 主线程零阻塞渲染
            </div>
          </div>

          <div className="glass rounded-xl p-5 flex flex-col items-start gap-3 hover:border-amber-400/30 transition-all duration-300">
            <div className="w-10 h-10 rounded-lg bg-emerald-400/10 border border-emerald-400/20 flex items-center justify-center text-emerald-400">
              <Wind size={20} strokeWidth={2} />
            </div>
            <div className="text-white font-semibold text-base">Flow Field</div>
            <div className="text-gray-500 text-sm leading-relaxed">
              流场向量引导 · 群体避障与聚合
            </div>
          </div>

          <div className="glass rounded-xl p-5 flex flex-col items-start gap-3 hover:border-amber-400/30 transition-all duration-300">
            <div className="w-10 h-10 rounded-lg bg-rose-400/10 border border-rose-400/20 flex items-center justify-center text-rose-400">
              <Route size={20} strokeWidth={2} />
            </div>
            <div className="text-white font-semibold text-base">JPS + A*</div>
            <div className="text-gray-500 text-sm leading-relaxed">
              跳点搜索加速 · 启发式最优路径
            </div>
          </div>
        </div>

        <Link
          to="/simulator"
          className="btn inline-flex items-center gap-3 px-10 py-4 rounded-xl bg-amber-400 text-[#0f1a0f] font-bold hover:bg-amber-300 shadow-[0_0_40px_rgba(245,158,11,0.3)] hover:shadow-[0_0_60px_rgba(245,158,11,0.45)]"
          style={{
            fontFamily: "'Rajdhani', 'Segoe UI', sans-serif",
            fontSize: '22px',
            letterSpacing: '0.02em',
          }}
        >
          <Play size={24} strokeWidth={2.5} fill="currentColor" />
          启动模拟器
        </Link>

        <div className="absolute bottom-6 left-0 right-0 flex justify-center">
          <div
            className="text-gray-600 text-sm tracking-wide"
            style={{ fontFamily: "'Source Code Pro', monospace" }}
          >
            React 18 · Vite · Canvas 2D · Virtual Threaded Worker Logic
          </div>
        </div>
      </div>
    </div>
  );
}
