import { useGameStore } from '../store';
import { cn } from '../lib/utils';

export default function SelectionHUD() {
  const units = useGameStore((s) => s.units);
  const selectedUnits = useGameStore((s) => s.selectedUnits);

  if (selectedUnits.size === 0) return null;

  const selected = units.filter((u) => selectedUnits.has(u.id));

  const totalHealth = selected.reduce((sum, u) => sum + u.health, 0);
  const totalMaxHealth = selected.reduce((sum, u) => sum + u.maxHealth, 0);
  const avgHealth = totalHealth / selected.length;
  const avgMax = totalMaxHealth / selected.length;
  const healthPct = totalMaxHealth > 0 ? (totalHealth / totalMaxHealth) * 100 : 0;

  const team0 = selected.filter((u) => u.team === 0).length;
  const team1 = selected.filter((u) => u.team === 1).length;

  const typeBreakdown = selected.reduce(
    (acc, u) => {
      acc[u.type] = (acc[u.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  return (
    <div
      className={cn(
        'fixed top-20 left-1/2 -translate-x-1/2 z-50',
        'bg-black/60 backdrop-blur-md border border-white/10 rounded-full px-5 py-2',
        'flex items-center gap-4 text-sm'
      )}
    >
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
        <span className="text-gray-200 font-semibold">
          已选择 <span className="text-amber-400">{selectedUnits.size}</span> 个单位
        </span>
      </div>

      <div className="w-px h-5 bg-white/10" />

      <div className="flex items-center gap-3 text-xs">
        {team0 > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span className="text-blue-300">{team0}</span>
          </span>
        )}
        {team1 > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            <span className="text-red-300">{team1}</span>
          </span>
        )}
      </div>

      <div className="w-px h-5 bg-white/10" />

      <div className="flex items-center gap-2 text-xs">
        {Object.entries(typeBreakdown).map(([type, count]) => (
          <span key={type} className="text-gray-400">
            {type === 'tank' ? '🛡' : type === 'worker' ? '⚙' : '⚔'} {count}
          </span>
        ))}
      </div>

      <div className="w-px h-5 bg-white/10" />

      <div className="flex items-center gap-2 w-40">
        <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              healthPct > 60 ? 'bg-green-500' : healthPct > 30 ? 'bg-yellow-500' : 'bg-red-500'
            )}
            style={{ width: `${healthPct}%` }}
          />
        </div>
        <span className="text-xs font-mono text-gray-300 w-16 text-right">
          {avgHealth.toFixed(0)}/{avgMax.toFixed(0)}
        </span>
      </div>
    </div>
  );
}
