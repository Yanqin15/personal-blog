'use client';

import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { ConfirmDialog } from './confirm-dialog';

type UnsavedContextValue = {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
  confirmIfDirty: (action: () => void) => void;
};

const UnsavedChangesContext = createContext<UnsavedContextValue>({
  dirty: false,
  setDirty: () => undefined,
  confirmIfDirty: (action) => action(),
});

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);

  const confirmIfDirty = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setPending(() => action);
    },
    [dirty],
  );

  const value = useMemo(() => ({ dirty, setDirty, confirmIfDirty }), [dirty, confirmIfDirty]);

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={Boolean(pending)}
        title="有未保存的修改"
        description="离开当前页会丢失尚未保存的内容。确定继续吗？"
        confirmText="离开"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const action = pending;
          setPending(null);
          setDirty(false);
          action?.();
        }}
      />
    </UnsavedChangesContext.Provider>
  );
}

export function useUnsavedChanges() {
  return useContext(UnsavedChangesContext);
}
