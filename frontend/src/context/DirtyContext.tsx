import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface DirtyContextValue {
  isDirty: boolean;
  setDirty: (key: string, dirty: boolean) => void;
}

const DirtyContext = createContext<DirtyContextValue>({
  isDirty: false,
  setDirty: () => undefined,
});

export function DirtyProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<Record<string, boolean>>({});

  const setDirty = useCallback((key: string, dirty: boolean) => {
    setFlags((prev) => {
      if (Boolean(prev[key]) === dirty) return prev;
      return { ...prev, [key]: dirty };
    });
  }, []);

  const value = useMemo(
    () => ({
      isDirty: Object.values(flags).some(Boolean),
      setDirty,
    }),
    [flags, setDirty],
  );

  return <DirtyContext.Provider value={value}>{children}</DirtyContext.Provider>;
}

export function useDirtyContext(): DirtyContextValue {
  return useContext(DirtyContext);
}
