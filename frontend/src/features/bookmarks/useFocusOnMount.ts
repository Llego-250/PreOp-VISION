import { useEffect, useRef } from 'react';

/** Move focus into an inline confirmation when it appears (keyboard users land on the safe choice). */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}
