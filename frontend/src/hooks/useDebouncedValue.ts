import { useEffect, useState } from 'react';

/** Returns `value` after it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const handle = globalThis.setTimeout(() => setDebounced(value), delayMs);
    return () => globalThis.clearTimeout(handle);
  }, [value, delayMs]);
  return debounced;
}
