import { formatBall } from '../../shared/ssq';

interface BallProps {
  num: number;
  color: 'red' | 'blue';
  size?: 'sm' | 'md' | 'lg';
  hit?: boolean;
  dimmed?: boolean;
  badge?: string;
}

export function Ball({ num, color, size = 'md', hit = false, dimmed = false, badge }: BallProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
        ? 'w-10 h-10 text-base'
        : 'w-8 h-8 text-sm';

  const baseColor =
    color === 'red'
      ? dimmed
        ? 'bg-rose-100 text-rose-500 border border-rose-200'
        : 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm'
      : dimmed
        ? 'bg-sky-100 text-sky-600 border border-sky-200'
        : 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm';

  const hitRing = hit ? 'ring-2 ring-amber-400 ring-offset-1 scale-105' : '';

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full font-semibold tabular-nums select-none transition-transform ${sizeClass} ${baseColor} ${hitRing}`}
    >
      {formatBall(num)}
      {badge && (
        <span className="absolute -top-1.5 -right-1.5 px-1 rounded-full bg-amber-500 text-[9px] leading-tight text-white font-bold shadow">
          {badge}
        </span>
      )}
    </span>
  );
}
