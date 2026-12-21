import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '../lib/api.ts';

/** Load data for a page. Pass null to wait. Ignores answers that arrive after the path changed. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    api<T>('GET', path).then((d) => live && setData(d), (e) => live && setError(errorText(e)));
    return () => { live = false; };
    // `deps` lets a page reload when the student changes something that affects the answer.
  }, [path, attempt, ...deps]);
  return { data, error, setData, reload: useCallback(() => setAttempt((n) => n + 1), []) };
}
