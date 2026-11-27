import { ChevronDown } from 'lucide-react';
import { STATUSES } from '@shared/constants.js';
import { statusOf } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { Popover, MenuItem } from '@/components/ui/Popover.jsx';

/** Coloured status selector (pill that opens a menu). */
export function StatusMenu({ value, onChange, size = 'md', disabled, align = 'start' }) {
  const s = statusOf(value);
  return (
    <Popover
      align={align}
      width={300}
      trigger={({ toggle }) => (
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border font-medium text-fg transition-[filter] hover:brightness-110 disabled:opacity-50',
            size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-[13px]',
          )}
          style={{
            backgroundColor: `color-mix(in srgb, ${s.color} 15%, transparent)`,
            borderColor: `color-mix(in srgb, ${s.color} 35%, transparent)`,
          }}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
          {s.label}
          <ChevronDown size={13} className="opacity-60" />
        </button>
      )}
    >
      {({ close }) =>
        STATUSES.map((st) => (
          <MenuItem
            key={st.key}
            color={st.color}
            checked={st.key === value}
            hint={st.hint}
            onClick={() => {
              close();
              if (st.key !== value) onChange(st.key);
            }}
          >
            {st.label}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

export default StatusMenu;
