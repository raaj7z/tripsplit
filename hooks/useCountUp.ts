import { useEffect, useRef, useState } from "react";

export function useCountUp(target: number, durationMs = 450): number {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = Number.isFinite(target) ? target : 0;
    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    function frame(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = startVal + (endVal - startVal) * eased;
      setDisplay(nextVal);
      if (progress < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        prevRef.current = endVal;
        setDisplay(endVal);
      }
    }

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      prevRef.current = endVal;
    };
  }, [target, durationMs]);

  return display;
}
