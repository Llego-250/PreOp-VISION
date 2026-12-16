import { useEffect, useState } from 'react';

/**
 * Creates a resource that owns GPU or other non-React state, and disposes it when the
 * component unmounts or `create` changes (keep `create` stable with useCallback).
 *
 * Creation and disposal happen in the same effect. In development, React StrictMode
 * mounts, cleans up and mounts again; creating the resource in useState and disposing
 * it in an effect would dispose the very resource still on screen. Returns null until
 * the first effect has run.
 */
export function useDisposable<T extends { dispose(): void }>(create: () => T): T | null {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    const resource = create();
    // The extra render is the point: the resource may only exist once mounted (see above).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(resource);
    return () => {
      resource.dispose();
      setValue((current) => (current === resource ? null : current));
    };
  }, [create]);

  return value;
}
