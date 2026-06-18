import { MousePointer2, Building2, Trash2, Move } from 'lucide-react';
import { useGameStore } from '../store';
import type { ToolMode } from '../engine/types';
import { cn } from '../lib/utils';

type ToolItem = {
  mode: ToolMode;
  icon: typeof MousePointer2;
  label: string;
};

const tools: ToolItem[] = [
  { mode: 'select', icon: MousePointer2, label: '选择' },
  { mode: 'build', icon: Building2, label: '建造' },
  { mode: 'destroy', icon: Trash2, label: '摧毁' },
  { mode: 'move', icon: Move, label: '移动' },
];

export default function ToolBar() {
  const toolMode = useGameStore((s) => s.toolMode);
  const setToolMode = useGameStore((s) => s.setToolMode);

  return (
    <div
      className={cn(
        'fixed top-1/2 left-4 -translate-y-1/2 z-50',
        'bg-black/50 backdrop-blur-md border border-white/10 rounded-xl p-2',
        'flex flex-col gap-2'
      )}
    >
      {tools.map(({ mode, icon: Icon, label }) => {
        const active = toolMode === mode;
        return (
          <button
            key={mode}
            onClick={() => setToolMode(mode)}
            title={label}
            className={cn(
              'group relative w-14 h-14 rounded-lg flex flex-col items-center justify-center gap-1',
              'transition-all duration-150 outline-none',
              active
                ? 'bg-amber-900/30 ring-2 ring-amber-500 text-amber-400'
                : 'hover:bg-white/10 text-gray-300 hover:text-white'
            )}
          >
            <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
            <span className="text-[10px] font-medium tracking-wide">{label}</span>
            <span
              className={cn(
                'absolute left-full ml-2 px-2 py-1 rounded text-xs whitespace-nowrap',
                'bg-black/80 text-gray-200 border border-white/10',
                'opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none'
              )}
            >
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
