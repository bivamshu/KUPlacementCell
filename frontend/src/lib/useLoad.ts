import { useCallback, useEffect, useRef, useState } from 'react';
import { messageFromError } from './api/errorMessages';

/**
 * Loads data when `load` changes (wrap it in useCallback) and on reload().
 * Responses that arrive after a newer request are ignored.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const result = await load();
      if (request !== latest.current) return;
      setData(result);
      setError('');
    } catch (err) {
      if (request === latest.current) setError(messageFromError(err));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    void reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  return { data, setData, error, setError, loading, reload };
}
