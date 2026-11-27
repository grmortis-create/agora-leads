import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { inputBase } from './Input.jsx';

/** Native select, styled. options: [{value,label,disabled}] or strings. */
export const Select = forwardRef(function Select({ options = [], placeholder, className, size = 'md', children, ...rest }, ref) {
  const h = size === 'sm' ? 'h-8 text-[13px]' : 'h-9';
  return (
    <div className={cn('relative min-w-0', className)}>
      <select ref={ref} className={cn(inputBase, h, 'cursor-pointer appearance-none truncate pl-3 pr-8')} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const opt = typeof o === 'object' ? o : { value: o, label: o };
          return (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          );
        })}
        {children}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
    </div>
  );
});

export default Select;
