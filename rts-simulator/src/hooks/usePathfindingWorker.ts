import { useRef, useEffect, useState } from 'react';
import {
  ensureEngine,
  getEngineWorker,
  getEngineSabLayout,
  subscribeEngine,
} from '../engine/engine';

export function usePathfindingWorker() {
  const [ready, setReady] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const sabLayoutRef = useRef<ReturnType<typeof getEngineSabLayout>>(null);

  useEffect(() => {
    const { worker, sabLayout } = ensureEngine();
    workerRef.current = worker;
    sabLayoutRef.current = sabLayout;

    const unsub = subscribeEngine(() => {
      workerRef.current = getEngineWorker();
      sabLayoutRef.current = getEngineSabLayout();
      setReady(true);
    });

    if (worker && sabLayout) {
      setReady(true);
    }

    return () => {
      unsub();
    };
  }, []);

  return {
    worker: workerRef.current,
    sabLayout: sabLayoutRef.current,
    ready,
  };
}
