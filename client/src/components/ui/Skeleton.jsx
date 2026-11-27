import { cn } from '@/lib/cn.js';

export function Skeleton({ className, style }) {
  return <div className={cn('skeleton rounded-md', className)} style={style} />;
}

export function SkeletonRows({ rows = 6, className }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3" style={{ width: `${55 + ((i * 17) % 35)}%` }} />
            <Skeleton className="h-2.5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
