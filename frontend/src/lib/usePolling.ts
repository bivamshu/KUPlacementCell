import { useEffect } from 'react';

/** Runs `task` now, then every `intervalMs` while the tab is visible. Failures wait for the next tick. */
export function usePolling(task: () => Promise<void>, intervalMs: number): void {
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let running = false;

    const tick = async () => {
      window.clearTimeout(timer);
      if (stopped || running) return;
      if (!document.hidden) {
        running = true;
        await task().catch(() => undefined);
        running = false;
      }
      // Wait for the answer before scheduling, so slow responses never pile up.
      if (!stopped) timer = window.setTimeout(() => void tick(), intervalMs);
    };

    const onVisible = () => {
      if (!document.hidden) void tick();
    };

    void tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [task, intervalMs]);
}
