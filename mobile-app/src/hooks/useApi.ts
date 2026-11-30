import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

/** Load data when the screen gains focus; exposes reload for pull-to-refresh and retry. */
export function useFocusData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const result = await loader();
      setData(result);
      setError('');
      loaded.current = true;
    } catch (e: any) {
      // Keep showing old data if we have it; only show the error screen on first load.
      if (!loaded.current) setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }, deps);

  useFocusEffect(useCallback(() => { run(); }, [run]));

  return { data, error, refreshing, reload: () => run(true), retry: () => { setError(''); run(); } };
}
