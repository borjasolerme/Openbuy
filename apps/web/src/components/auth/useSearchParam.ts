'use client';

import { useEffect, useState } from 'react';

/**
 * One query parameter of the current URL, read after mount (null until then
 * and when absent). The auth pages are static, so they read it in the browser.
 */
export function useSearchParam(name: string): string | null | undefined {
  const [value, setValue] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount
    setValue(new URLSearchParams(window.location.search).get(name));
  }, [name]);
  return value;
}
