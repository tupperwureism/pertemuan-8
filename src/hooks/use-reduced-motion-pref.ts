import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

function readInitialReducedMotion(): boolean {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/**
 * Mengikuti preferensi Reduce Motion sistem agar animasi monoline ringan tetap nyaman diakses.
 */
export function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState<boolean>(readInitialReducedMotion);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (active) setReduced(enabled);
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return reduced;
}
