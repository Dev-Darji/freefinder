import { useState } from 'react';
import { platform } from '@/platform';

const STORAGE_KEY = 'lp_demo_link';

/** Whether messages carry the sample site link, and the public address it uses. */
export function useDemoLink() {
  const [enabled, setEnabledState] = useState(() => platform.storage.get(STORAGE_KEY) !== '0');
  // Null on a developer machine: customers could not open a localhost link.
  const publicUrl = platform.config.getPublicSiteUrl();
  return {
    enabled,
    available: publicUrl !== null,
    baseUrl: enabled ? publicUrl : null,
    setEnabled: (next: boolean) => {
      platform.storage.set(STORAGE_KEY, next ? '1' : '0');
      setEnabledState(next);
    },
  };
}
