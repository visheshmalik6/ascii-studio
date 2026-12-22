import { useCallback, useState } from "react";

export function useStudioHistory<T>(initial: T, maxHistory = 30) {
  const [past, setPast] = useState<T[]>([]);
  const [present, setPresent] = useState<T>(initial);
  const [future, setFuture] = useState<T[]>([]);

  const set = useCallback(
    (updater: T | ((prev: T) => T), record = true) => {
      setPresent((prev) => {
        const next = typeof updater === "function" ? (updater as (p: T) => T)(prev) : updater;
        if (record && next !== prev) {
          setPast((p) => [...p.slice(-(maxHistory - 1)), prev]);
          setFuture([]);
        }
        return next;
      });
    },
    [maxHistory]
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setPresent((curr) => {
        setFuture((f) => [curr, ...f]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPresent((curr) => {
        setPast((p) => [...p, curr]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const reset = useCallback((value: T) => {
    setPast((p) => [...p.slice(-(maxHistory - 1)), present]);
    setPresent(value);
    setFuture([]);
  }, [maxHistory, present]);

  return {
    state: present,
    set,
    undo,
    redo,
    reset,
    canUndo: past.length > 0,
    canRedo: future.length > 0
  };
}
