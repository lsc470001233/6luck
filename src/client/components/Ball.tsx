import { formatBall } from '../../shared/ssq';

interface BallProps {
  num: number;
  color: 'red' | 'blue' | 'amber' | 'indigo' | 'teal';
  size?: 'sm' | 'md' | 'lg';
  hit?: boolean;
  dimmed?: boolean;
  badge?: string;
  unpadded?: boolean;
}

const SPHERE_CLASSES: Record<BallProps['color'], { solid: string; dimmed: string }> = {
  red: {
    solid: 'lottery-sphere-red text-white',
    dimmed: 'bg-red-50 text-red-400 border border-red-200/80',
  },
  blue: {
    solid: 'lottery-sphere-blue text-white',
    dimmed: 'bg-blue-50 text-blue-400 border border-blue-200/80',
  },
  amber: {
    solid: 'lottery-sphere-amber text-white',
    dimmed: 'bg-amber-50 text-amber-500 border border-amber-200/80',
  },
  indigo: {
    solid: 'lottery-sphere-indigo text-white',
    dimmed: 'bg-indigo-50 text-indigo-400 border border-indigo-200/80',
  },
  teal: {
    solid: 'lottery-sphere-teal text-white',
    dimmed: 'bg-teal-50 text-teal-500 border border-teal-200/80',
  },
};

export function Ball({
  num,
  color,
  size = 'md',
  hit = false,
  dimmed = false,
  badge,
  unpadded = false,
}: BallProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-[13px]'
      : size === 'lg'
        ? 'w-11 h-11 text-base'
        : 'w-9 h-9 text-sm';

  const palette = SPHERE_CLASSES[color];
  const colorClass = dimmed ? palette.dimmed : palette.solid;
  const hitRing = hit ? 'ring-2 ring-amber-400 ring-offset-2 scale-105' : '';

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full font-bold tabular-nums select-none motion-snappy ${sizeClass} ${colorClass} ${hitRing}`}
    >
      {unpadded ? String(num) : formatBall(num)}
      {badge && (
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 text-[10px] text-white font-bold flex items-center justify-center shadow-sm">
          {badge}
        </span>
      )}
    </span>
  );
}
