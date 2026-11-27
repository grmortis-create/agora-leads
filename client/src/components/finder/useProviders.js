import { useMemo } from 'react';
import { useApi } from '@/lib/hooks.js';

/** AI provider options for a <Select>: "Auto" first, then the enabled providers. */
export function useProviderOptions({ autoLabel = 'Auto (default provider)' } = {}) {
  const { data, error, loading } = useApi('/ai/providers', [], { initial: [] });
  const options = useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    return [
      { value: '', label: autoLabel },
      ...list
        .filter((p) => p.enabled !== false)
        .map((p) => ({
          value: p.key,
          label: `${p.label || p.key}${p.model ? ` · ${p.model}` : ''}${p.available === false ? ' (not available)' : ''}${p.free ? ' · free' : ''}`,
        })),
    ];
  }, [data, autoLabel]);
  return { options, providers: Array.isArray(data) ? data : [], error, loading };
}

export default useProviderOptions;
