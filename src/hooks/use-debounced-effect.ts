import { useEffect, useRef } from "react";

export function useDebouncedEffect(
  effect: () => void,
  delay: number,
  dependencies: unknown[],
) {
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      effect();
    }, delay);

    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, dependencies);
}
